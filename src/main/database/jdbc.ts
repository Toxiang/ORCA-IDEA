import { spawnProcess } from '@orca/process-host'
import { readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import jdbcSource from '../../../resources/database/OrcaJdbc.java?asset'
import {
  DATABASE_ROWS,
  DATABASE_SCHEMA_ROWS,
  type DataSource,
  type GridRequest,
  type DatabaseResponse
} from '../../shared/database'
import { projectJdk } from '../java-navigation/maven-environment'

type Server = Exclude<DataSource, { engine: 'sqlite' }>

async function driverJar(mysql: boolean): Promise<string> {
  const custom = mysql ? process.env.ORCA_MYSQL_JDBC_JAR : process.env.ORCA_POSTGRESQL_JDBC_JAR
  if (
    custom &&
    path.isAbsolute(custom) &&
    custom.endsWith('.jar') &&
    (await stat(custom)).isFile()
  ) {
    return custom
  }
  const artifact = mysql ? 'mysql-connector-j' : 'postgresql'
  const base = path.join(
    homedir(),
    '.m2',
    'repository',
    mysql ? 'com/mysql' : 'org/postgresql',
    artifact
  )
  const versions = (await readdir(base).catch(() => [])).filter((v) => /^\d+(\.\d+)+$/.test(v))
  const versionOrder = new Intl.Collator('en', { numeric: true })
  for (const version of versions.sort((a, b) => versionOrder.compare(b, a))) {
    const jar = path.join(base, version, `${artifact}-${version}.jar`)
    if ((await stat(jar).catch(() => null))?.isFile()) {
      return jar
    }
  }
  throw new Error(
    `Missing JDBC driver. Install ${artifact} in ~/.m2/repository or set ${mysql ? 'ORCA_MYSQL_JDBC_JAR' : 'ORCA_POSTGRESQL_JDBC_JAR'}.`
  )
}

function jdbcUrl(source: Server): string {
  const { engine, host, port, database } = source
  if (
    !['mysql', 'postgresql'].includes(engine) ||
    typeof host !== 'string' ||
    !/^[a-zA-Z0-9.-]+$/.test(host) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    typeof database !== 'string' ||
    !database ||
    /[/?#\\;:&%=\s]/.test(database)
  ) {
    throw new Error('Invalid host, port or database.')
  }
  const local = host === '127.0.0.1' || host === 'localhost'
  const tls =
    engine === 'mysql'
      ? local
        ? 'sslMode=PREFERRED'
        : 'sslMode=VERIFY_IDENTITY'
      : local
        ? 'sslmode=prefer'
        : 'sslmode=verify-full'
  return `jdbc:${engine}://${host}:${port}/${encodeURIComponent(database)}?${tls}`
}

function encode(text: string): string {
  return Buffer.from(text).toString('base64')
}
function decode(text: string): string {
  return Buffer.from(text, 'base64').toString('utf8')
}
function parseLine(line: string): DatabaseResponse {
  const [kind, meta, data, token, keys, writable] = line.split('\t')
  if (kind === 'committed' || kind === 'rolledBack' || kind === 'conflict') {
    return { kind }
  }
  if (kind === 'staged') {
    return { kind, value: meta === '-' ? null : decode(meta) }
  }
  if (kind === 'fatal') {
    return { kind: 'error', message: decode(meta), disconnected: true }
  }
  if (kind === 'changes') {
    return { kind: 'result', columns: [], rows: [], changes: Number(meta), truncated: false }
  }
  if (kind === 'rows' && data !== undefined) {
    const [header, ...rows] = data.split(';')
    return {
      kind: 'result',
      columns: header.split(',').map(decode),
      rows: rows.map((row) =>
        row.split(',').map((value) => (value === '-' ? null : decode(value)))
      ),
      truncated: meta === 'true',
      grid: token
        ? { token, keys: keys.split(',').map(Number), writable: writable.split(',').map(Number) }
        : undefined
    }
  }
  return { kind: 'error', message: kind === 'error' ? decode(meta) : 'Unexpected JDBC response.' }
}

export async function startJdbc(
  source: Server,
  password: string,
  reply: (response: DatabaseResponse) => void,
  exit: (message: string) => void
) {
  const mysql = source.engine === 'mysql'
  const url = jdbcUrl(source)
  const jar = await driverJar(mysql)
  let jdk = await projectJdk('')
  if (!jdk || jdk.major < 11) {
    for (const home of [
      process.env.JAVA_HOME21,
      process.env.JAVA_HOME17,
      process.env.ORCA_JAVA_HOME_21,
      process.env.ORCA_JAVA17_HOME
    ]) {
      if (!home) {
        continue
      }
      jdk = await projectJdk(home)
      if (jdk && jdk.major >= 11) {
        break
      }
    }
  }
  if (!jdk || jdk.major < 11) {
    throw new Error('JDBC requires JDK 11+ on PATH or JAVA_HOME.')
  }
  const child = spawnProcess({
    program: jdk.executable,
    args: ['-Xmx256m', '-cp', jar, jdbcSource],
    stdio: 'pipe',
    timeoutMs: null,
    cwd: homedir(),
    env: { ...process.env, JAVA_TOOL_OPTIONS: '', JDK_JAVA_OPTIONS: '', _JAVA_OPTIONS: '' }
  })
  child.stderr.resume()
  const lines = createInterface({ input: child.stdout })
  lines.on('line', (line) => reply(parseLine(line)))
  child.on('error', (error) => exit(error.message))
  child.stdin.on('error', () => exit('JDBC connection closed.'))
  child.on('close', () => exit('JDBC connection closed. Check the driver and JDK.'))
  child.stdin.write(`${[url, source.user, password].map(encode).join('\t')}\n`)
  const schema = `SELECT table_schema, table_name, column_name, data_type FROM information_schema.columns WHERE ${
    mysql
      ? 'table_schema = DATABASE()'
      : "table_schema NOT IN ('pg_catalog','information_schema') AND table_schema NOT LIKE 'pg_toast%'"
  } ORDER BY table_schema, table_name, ordinal_position LIMIT ${DATABASE_SCHEMA_ROWS + 1}`
  return {
    send(statement?: string, _confirmed?: boolean, grid?: GridRequest) {
      if (grid) {
        const args =
          grid.action === 'preview'
            ? [DATABASE_ROWS, encode(grid.target.schema), encode(grid.target.table)]
            : grid.action === 'stage'
              ? [grid.token, grid.row, grid.column, grid.value === null ? '-' : encode(grid.value)]
              : [grid.token]
        child.stdin.write(`${[grid.action, ...args].join('\t')}\n`)
        return
      }
      child.stdin.write(
        `${statement ? DATABASE_ROWS : DATABASE_SCHEMA_ROWS}\t${encode(statement ?? schema)}${statement ? '' : '\tschema'}\n`
      )
    },
    cancel() {
      child.stdin.write('cancel\n')
    },
    close() {
      child.kill()
    }
  }
}

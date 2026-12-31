import { utilityProcess } from 'electron'
import { open, realpath } from 'node:fs/promises'
import path from 'node:path'
import {
  DATABASE_ROWS,
  DATABASE_SCHEMA_ROWS,
  type GridRequest,
  type DatabaseRequest,
  type DatabaseScope,
  type DatabaseResponse
} from '../../shared/database'
import { isStrictlyInsideCanonicalRoot } from '../java-navigation/java-navigation-workspace'
import sqliteWorker from '../../../resources/database/sqlite-worker.cjs?asset'
import { startJdbc } from './jdbc'

type Driver = {
  send: (statement?: string, confirmed?: boolean, grid?: GridRequest) => void
  cancel?: () => void
  close: () => void
}
type ConnectRequest = Extract<DatabaseRequest, { action: 'connect' }>

async function sqliteFile(root: string, file: string): Promise<string> {
  if (typeof file !== 'string' || !file.trim()) {
    throw new Error('Choose an existing SQLite database.')
  }
  const location = await realpath(path.resolve(root, file))
  if (!path.isAbsolute(file) && !isStrictlyInsideCanonicalRoot(root, location)) {
    throw new Error('Relative paths must stay inside the workspace.')
  }
  const handle = await open(location, 'r')
  try {
    if (!(await handle.stat()).isFile()) {
      throw new Error('Choose a regular file.')
    }
    const header = Buffer.alloc(16)
    await handle.read(header, 0, 16, 0)
    if (header.toString() !== 'SQLite format 3\0') {
      throw new Error('Expected an existing SQLite 3 database.')
    }
  } finally {
    await handle.close()
  }
  return location
}

export class Connection {
  private driver?: Driver
  private pending?: (result: DatabaseResponse) => void
  private timer?: ReturnType<typeof setTimeout>
  private approval?: string
  private stopped = false
  private closed = false
  private sqlite = false
  private transaction?: string
  private gridOperation = false
  constructor(
    readonly owner: number,
    readonly scope: DatabaseScope,
    private remove: () => void
  ) {}

  private respond = (result: DatabaseResponse): void => {
    const complete = this.pending
    this.pending = undefined
    clearTimeout(this.timer)
    complete?.(result)
  }
  close = (message?: string): void => {
    if (this.closed) {
      return
    }
    this.closed = true
    this.remove()
    this.driver?.close()
    this.respond(message ? { kind: 'error', message, disconnected: true } : { kind: 'closed' })
  }
  async connect(root: string, { source, password }: ConnectRequest): Promise<DatabaseResponse> {
    if (source.engine === 'sqlite') {
      this.sqlite = true
      const file = await sqliteFile(root, source.file)
      if (this.closed) {
        return { kind: 'closed' }
      }
      const worker = utilityProcess.fork(sqliteWorker, [], {
        serviceName: 'Orca SQLite',
        stdio: 'ignore'
      })
      worker.on('message', this.respond)
      worker.on('exit', () => this.close('SQLite connection closed.'))
      worker.on('error', () => this.close('SQLite worker failed.'))
      let first = true
      this.driver = {
        send(statement, confirmed, grid) {
          worker.postMessage({
            grid,
            file: first ? file : undefined,
            statement,
            confirmed,
            limit: statement || grid ? DATABASE_ROWS : DATABASE_SCHEMA_ROWS
          })
          first = false
        },
        close() {
          worker.kill()
        }
      }
    } else {
      const driver = await startJdbc(source, password, this.respond, this.close)
      if (this.closed) {
        driver.close()
        return { kind: 'closed' }
      }
      this.driver = driver
    }
    const result = await this.query({ action: 'schema' })
    if (result.kind !== 'result') {
      this.close()
    }
    return result
  }

  stop(): DatabaseResponse {
    if (this.gridOperation || this.transaction) {
      throw new Error('Finish the database edit before stopping.')
    }
    if (this.driver?.cancel && this.pending) {
      this.stopped = true
      this.driver.cancel()
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.close(), 2500)
    } else {
      this.close()
    }
    return { kind: 'closed' }
  }

  async disconnect(): Promise<DatabaseResponse> {
    try {
      if (this.transaction && !this.pending) {
        await this.query({ action: 'rollback', token: this.transaction })
      }
    } finally {
      this.close()
    }
    return { kind: 'closed' }
  }

  async query(
    request: Exclude<DatabaseRequest, ConnectRequest | { action: 'disconnect' | 'stop' }>
  ): Promise<DatabaseResponse> {
    if (!this.driver || this.pending) {
      throw new Error('A database operation is already running.')
    }
    const statement = request.action === 'execute' ? request.sql.trim() : undefined
    const confirmed =
      request.action === 'execute' && request.confirmed === true && statement === this.approval
    this.approval = undefined
    const grid = request.action === 'execute' || request.action === 'schema' ? undefined : request
    if (this.transaction || grid?.action === 'commit' || grid?.action === 'rollback') {
      if (
        !this.transaction ||
        (grid?.action !== 'commit' && grid?.action !== 'rollback') ||
        grid.token !== this.transaction
      ) {
        throw new Error('Missing or stale database transaction.')
      }
    }
    if (
      grid?.action === 'preview' &&
      ![grid.target.schema, grid.target.table].every(
        (name) =>
          typeof name === 'string' && name.length > 0 && name.length <= 1024 && !name.includes('\0')
      )
    ) {
      throw new Error('Invalid database table.')
    }
    if (
      grid &&
      grid.action !== 'preview' &&
      (typeof grid.token !== 'string' || !/^[\da-f-]{36}$/i.test(grid.token))
    ) {
      throw new Error('Invalid edit token.')
    }
    if (
      grid?.action === 'stage' &&
      (!Number.isSafeInteger(grid.row) ||
        !Number.isSafeInteger(grid.column) ||
        (grid.value !== null &&
          (typeof grid.value !== 'string' ||
            grid.value.includes('\0') ||
            grid.value.length > 2_000_000)))
    ) {
      throw new Error('Invalid database edit.')
    }
    if (statement !== undefined) {
      if (!statement || statement.length > 65536 || statement.includes('\0')) {
        throw new Error('Invalid SQL or statement longer than 64 KiB.')
      }
      if (!this.sqlite && statement.replace(/;$/, '').includes(';')) {
        throw new Error('Run one SQL statement at a time.')
      }
      // JDBC functions can write even from a SELECT. Only simple table reads skip review.
      const simpleRead = this.sqlite
        ? /^(select|with)\b/i.test(statement)
        : /^select\s+(?:\d+|(?:\*|\w+(?:\s*,\s*\w+)*)\s+from\s+(?:\w+(?:\.\w+)?|"[\w ]+"\."[\w ]+"|`[\w ]+`\.`[\w ]+`)(?:\s+limit\s+\d+)?)\s*;?$/i.test(
            statement
          )
      if (!simpleRead && !confirmed) {
        this.approval = statement
        return { kind: 'confirm' }
      }
    }
    this.stopped = false
    this.gridOperation = !!grid && grid.action !== 'preview'
    const response = await new Promise<DatabaseResponse>((resolve) => {
      this.pending = resolve
      this.timer = setTimeout(
        () => this.close('Query timed out. Connection closed.'),
        statement || grid?.action === 'preview' ? 120000 : 30000
      )
      this.driver?.send(statement, confirmed, grid)
    })
    this.gridOperation = false
    if (response.kind === 'staged' && grid?.action === 'stage') {
      this.transaction = grid.token
    } else if (response.kind === 'committed' || response.kind === 'rolledBack') {
      this.transaction = undefined
    } else if (response.kind === 'error' && response.disconnected) {
      this.close()
    }
    if (response.kind === 'confirm') {
      this.approval = statement
    }
    if (this.stopped && !this.closed) {
      return { kind: 'error', message: 'Query cancelled.' }
    }
    return response
  }
}

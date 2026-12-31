const { DatabaseSync, constants: sql } = require('node:sqlite')
const { randomUUID } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')

let database
const reads = new Set([
  sql.SQLITE_READ,
  sql.SQLITE_SELECT,
  sql.SQLITE_FUNCTION,
  sql.SQLITE_RECURSIVE
])
const blocked = new Set([
  sql.SQLITE_ATTACH,
  sql.SQLITE_DETACH,
  sql.SQLITE_PRAGMA,
  sql.SQLITE_TRANSACTION,
  sql.SQLITE_SAVEPOINT
])

let snapshot
let pending

function identifier(name) {
  return `"${name.replaceAll('"', '""')}"`
}

function readTable(db, target, limit) {
  const { schema, table } = target
  if (schema !== 'main') {
    throw new Error('Unknown SQLite schema.')
  }
  const name = `main.${identifier(table)}`
  const raw = []
  const result = read(db, `SELECT * FROM ${name}`, limit, raw)
  const kind = db
    .prepare("SELECT type FROM pragma_table_list WHERE schema='main' AND name=?")
    .get(table)
  if (
    kind?.type !== 'table' ||
    /^sqlite_/i.test(table) ||
    raw.some((row) => row.some((v) => v instanceof Uint8Array))
  ) {
    return result
  }
  const info = db.prepare("SELECT * FROM pragma_table_xinfo(?, 'main') ORDER BY cid").all(table)
  const keys = info.filter((c) => c.pk).map((c) => c.cid)
  const writable = info.filter((c) => !c.pk && !c.hidden).map((c) => c.cid)
  if (
    !keys.length ||
    !writable.length ||
    info.length !== result.columns.length ||
    info.some((c) => c.name !== result.columns[c.cid])
  ) {
    return result
  }
  const token = randomUUID()
  const version = db.prepare('PRAGMA main.schema_version').get().schema_version
  snapshot = { token, keys, writable, version, name, columns: result.columns, raw }
  return { ...result, grid: { token, keys, writable } }
}

function stage(db, { token, row, column, value }) {
  const previous = snapshot?.raw[row]
  if (
    !previous ||
    snapshot.token !== token ||
    !snapshot.writable.includes(column) ||
    snapshot.keys.some((i) => previous[i] === null) ||
    (value !== null && typeof value !== 'string')
  ) {
    throw new Error('Invalid or stale edit. Preview the table again.')
  }
  const { keys, name, columns, version } = snapshot
  const where = keys.map((i) => `${identifier(columns[i])} = ?`).join(' AND ')
  const values = keys.map((i) => previous[i])
  db.exec('BEGIN IMMEDIATE')
  if (db.prepare('PRAGMA main.schema_version').get().schema_version !== version) {
    return { kind: 'conflict' }
  }
  const check = db.prepare(`SELECT * FROM ${name} WHERE ${where} LIMIT 2`)
  check.setReadBigInts(true)
  check.setReturnArrays(true)
  if (!isDeepStrictEqual(check.all(...values), [previous])) {
    return { kind: 'conflict' }
  }
  const update = db.prepare(`UPDATE ${name} SET ${identifier(columns[column])} = ? WHERE ${where}`)
  if (update.run(value, ...values).changes !== 1) {
    return { kind: 'conflict' }
  }
  const actual = check.get(...values)
  if (!actual || actual[column] instanceof Uint8Array) {
    return { kind: 'conflict' }
  }
  pending = token
  return { kind: 'staged', value: actual[column] === null ? null : String(actual[column]) }
}

function gridQuery(db, grid, limit) {
  db.setAuthorizer(null)
  if (pending) {
    if (grid?.token !== pending || !['commit', 'rollback'].includes(grid.action)) {
      throw new Error('Missing or stale database transaction.')
    }
    db.exec(grid.action === 'commit' ? 'COMMIT' : 'ROLLBACK')
    pending = undefined
    snapshot = undefined
    return { kind: grid.action === 'commit' ? 'committed' : 'rolledBack' }
  }
  try {
    if (grid.action === 'preview') {
      snapshot = undefined
      db.exec('BEGIN')
      return readTable(db, grid.target, limit)
    }
    if (grid.action === 'stage') {
      return stage(db, grid)
    }
    throw new Error('No active transaction.')
  } finally {
    if (!pending && db.isTransaction) {
      db.exec('ROLLBACK')
    }
  }
}

function query({ file, statement, confirmed, limit, grid }) {
  if (file) {
    database = new DatabaseSync(file, { timeout: 3000 })
    database.exec('PRAGMA trusted_schema=OFF')
    database.exec('PRAGMA foreign_keys=ON')
  }
  const db = database
  if (!db) {
    throw new Error('SQLite is disconnected.')
  }
  if (grid || pending) {
    return gridQuery(db, grid, limit)
  }
  if (statement) {
    snapshot = undefined
  }
  let needsConfirmation = false
  db.setAuthorizer(
    statement
      ? (code) => {
          if (blocked.has(code)) {
            return sql.SQLITE_DENY
          }
          if (!confirmed && !reads.has(code)) {
            needsConfirmation = true
            return sql.SQLITE_DENY
          }
          return sql.SQLITE_OK
        }
      : null
  )
  try {
    const queryText =
      statement ??
      `SELECT 'main', s.name, c.name, c.type
      FROM sqlite_schema s JOIN pragma_table_xinfo(s.name) c
      WHERE s.type IN ('table', 'view') AND s.name NOT LIKE 'sqlite_%' AND c.hidden <> 1
      ORDER BY s.name, c.cid LIMIT ${limit + 1}`
    return read(db, queryText, limit)
  } catch (error) {
    if (needsConfirmation) {
      return { kind: 'confirm' }
    }
    throw error
  }
}

function read(db, queryText, limit, originals) {
  const prepared = db.prepare(queryText)
  if (queryText.slice(prepared.sourceSQL.length).trim()) {
    throw new Error('Run one SQL statement at a time.')
  }
  prepared.setReadBigInts(true)
  prepared.setReturnArrays(true)
  const columns = prepared.columns().map((column) => column.name)
  if (!columns.length) {
    const before = db.prepare('SELECT total_changes() AS n').get()?.n
    const { changes } = prepared.run()
    const after = db.prepare('SELECT total_changes() AS n').get()?.n
    return {
      kind: 'result',
      columns,
      rows: [],
      truncated: false,
      changes: before === after ? 0 : Number(changes)
    }
  }
  const rows = []
  let size = 0
  let truncated = false
  for (const raw of prepared.iterate()) {
    if (rows.length >= limit || size >= 2_000_000) {
      truncated = true
      break
    }
    originals?.push(raw)
    const row = Object.values(raw).map((value) => {
      if (value === null) {
        return null
      }
      const text = value instanceof Uint8Array ? `BLOB (${value.length} B)` : String(value)
      size += text.length + 1
      return text
    })
    rows.push(row)
  }
  return { kind: 'result', columns, rows, truncated }
}

process.parentPort.on('message', ({ data }) => {
  try {
    process.parentPort.postMessage(query(data))
  } catch (error) {
    process.parentPort.postMessage({
      kind: 'error',
      disconnected: !!database && database.isTransaction !== !!pending,
      message: error instanceof Error ? error.message : String(error)
    })
  }
})

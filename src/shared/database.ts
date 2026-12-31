export type DatabaseScope = { worktreeId: string; projectRoot: string }
export type DataSource = { id: string; name: string } & (
  | { engine: 'sqlite'; file: string }
  | { engine: 'mysql' | 'postgresql'; host: string; port: number; database: string; user: string }
)
export type DatabaseTable = { schema: string; table: string }
export type GridEdit = {
  token: string
  row: number
  column: number
  value: string | null
}
export type GridRequest =
  | { action: 'preview'; target: DatabaseTable }
  | ({ action: 'stage' } & GridEdit)
  | { action: 'commit' | 'rollback'; token: string }
export type DatabaseRequest =
  | GridRequest
  | { action: 'connect'; source: DataSource; password: string }
  | { action: 'schema' }
  | { action: 'disconnect' | 'stop' }
  | { action: 'execute'; sql: string; confirmed?: boolean }
export type QueryResult = {
  kind: 'result'
  columns: string[]
  rows: (string | null)[][]
  truncated: boolean
  changes?: number
  grid?: { token: string; keys: number[]; writable: number[] }
}
export type DatabaseResponse =
  | QueryResult
  | { kind: 'staged'; value: string | null }
  | { kind: 'committed' | 'rolledBack' }
  | { kind: 'conflict' }
  | { kind: 'confirm' | 'closed' }
  | { kind: 'error'; message: string; disconnected?: boolean }
export type DatabaseApi = {
  request: (scope: DatabaseScope, request: DatabaseRequest) => Promise<DatabaseResponse>
  chooseFile: () => Promise<string | undefined>
}
export const DATABASE_ROWS = 5000
export const DATABASE_PAGE_SIZE = 100
export const DATABASE_SCHEMA_ROWS = 3000
export const DATABASE_CHANNEL = 'workspaceDatabase:request'
export const DATABASE_PICK = 'workspaceDatabase:chooseFile'

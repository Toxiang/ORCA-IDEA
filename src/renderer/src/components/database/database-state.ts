import type {
  DataSource,
  DatabaseRequest,
  DatabaseTable,
  GridEdit,
  QueryResult
} from '../../../../shared/database'

export type ResultTab = {
  id: number
  sql: string
  result: QueryResult
  page: number
  table?: DatabaseTable
}
export type SchemaTarget = { schema: string; table: string; column?: string }
export const emptyResults = {
  tabs: [],
  active: undefined,
  target: undefined,
  transaction: undefined,
  outcome: undefined
}

export type DatabaseTransaction = GridEdit & { tab: ResultTab }

export type State = {
  sources: DataSource[]
  selected?: string
  picking?: boolean
  incoming?: string
  connected: boolean
  busy?: DatabaseRequest['action']
  schema?: QueryResult
  tabs: ResultTab[]
  active?: number
  history: string[]
  target?: SchemaTarget
  sql: string
  error?: string
  review?: string
  stopped?: boolean
  transaction?: DatabaseTransaction
  outcome?: 'committed' | 'rolledBack' | 'conflict'
}

export function sourcesFor(key: string): DataSource[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(data)
      ? data.filter(
          (source) =>
            source?.id && source.name && ['sqlite', 'mysql', 'postgresql'].includes(source.engine)
        )
      : []
  } catch {
    return []
  }
}

import {
  DATABASE_PAGE_SIZE,
  type DataSource,
  type DatabaseApi,
  type DatabaseRequest,
  type DatabaseScope,
  type DatabaseTable
} from '../../../../shared/database'
import { emptyResults, sourcesFor, type SchemaTarget, type State } from './database-state'
export type { DatabaseTransaction, ResultTab, SchemaTarget } from './database-state'

function createSession(api: DatabaseApi, scope: DatabaseScope, key: string) {
  const listeners = new Set<() => void>()
  const sources = sourcesFor(key)
  let nextId = 1
  const histories = new Map<string, string[]>()
  let state: State = {
    sources,
    selected: sources.length === 1 ? sources[0].id : undefined,
    connected: false,
    sql: '',
    history: [],
    ...emptyResults
  }
  function set(patch: Partial<State>) {
    state = { ...state, ...patch }
    for (const listener of listeners) {
      listener()
    }
  }
  function select(id?: string) {
    if (!state.connected && !state.busy) {
      set({
        selected: id,
        picking: false,
        schema: undefined,
        ...emptyResults,
        history: id ? (histories.get(id) ?? []) : [],
        review: undefined,
        error: undefined,
        sql: '',
        stopped: false
      })
    }
  }
  function save(next: DataSource[], id?: string) {
    if (state.connected || state.busy) {
      return
    }
    try {
      localStorage.setItem(key, JSON.stringify(next))
      if (
        state.selected &&
        !next.some((item) => item.id === state.selected && state.sources.includes(item))
      ) {
        histories.delete(state.selected)
      }
      set({ sources: next })
      select(id)
    } catch (error) {
      set({ error: String(error) })
    }
  }
  function invalidatePreviews() {
    set({
      tabs: state.tabs.map((tab) =>
        tab.result.grid ? { ...tab, result: { ...tab.result, grid: undefined } } : tab
      )
    })
  }
  function previewSql(target: DatabaseTable) {
    const source = state.sources.find((item) => item.id === state.selected)
    const quote = source?.engine === 'mysql' ? '`' : '"'
    const identifier = (name: string) => quote + name.replaceAll(quote, quote + quote) + quote
    return `SELECT * FROM ${identifier(target.schema)}.${identifier(target.table)}`
  }
  async function perform(request: DatabaseRequest) {
    const { transaction } = state
    const finish = request.action === 'commit' || request.action === 'rollback'
    if (
      state.busy ||
      (transaction && !finish && request.action !== 'disconnect') ||
      (finish && request.token !== transaction?.token)
    ) {
      return
    }
    const current = state.tabs.find((tab) => tab.id === state.active)
    if (
      request.action === 'stage' &&
      (!current?.table || current.result.grid?.token !== request.token)
    ) {
      return
    }
    set({
      busy: request.action,
      error: undefined,
      review: undefined,
      stopped: false,
      outcome: undefined
    })
    if (request.action === 'preview' || request.action === 'execute') {
      invalidatePreviews()
    }
    try {
      let response = await api.request(scope, request)
      if (
        (response.kind === 'committed' || response.kind === 'rolledBack') &&
        transaction?.tab.table
      ) {
        const { tab } = transaction
        set({ transaction: undefined, outcome: response.kind })
        invalidatePreviews()
        response = await api.request(scope, { action: 'preview', target: transaction.tab.table })
        if (response.kind === 'result') {
          const lastPage = Math.max(0, Math.ceil(response.rows.length / DATABASE_PAGE_SIZE) - 1)
          const refreshed = { ...tab, result: response, page: Math.min(tab.page, lastPage) }
          set({
            tabs: state.tabs.map((item) => (item.id === tab.id ? refreshed : item)),
            active: tab.id
          })
          return
        }
      }
      if (response.kind === 'closed' || (response.kind === 'error' && response.disconnected)) {
        set({ connected: false, schema: undefined, ...emptyResults })
      }
      if (response.kind === 'staged' && current && request.action === 'stage') {
        set({ transaction: { ...request, tab: current, value: response.value } })
      } else if (response.kind === 'conflict') {
        invalidatePreviews()
        set({ outcome: 'conflict' })
      } else if (response.kind === 'error') {
        if (!state.stopped) {
          set({ error: response.message })
        }
      } else if (response.kind === 'confirm' && request.action === 'execute') {
        set({ review: request.sql })
      } else if (response.kind === 'result') {
        if (request.action === 'execute' || request.action === 'preview') {
          const sql = request.action === 'execute' ? request.sql : previewSql(request.target)
          const table = request.action === 'preview' ? request.target : undefined
          const tab = { id: nextId++, sql, result: response, page: 0, table }
          const history = [sql, ...state.history.filter((text) => text !== sql)].slice(0, 40)
          if (state.selected) {
            histories.set(state.selected, history)
          }
          set({ tabs: [tab, ...state.tabs].slice(0, 6), active: tab.id, history })
          if (request.action === 'execute' && request.confirmed) {
            const schema = await api.request(scope, { action: 'schema' })
            if (schema.kind === 'result') {
              set({ schema })
            } else if (schema.kind === 'error') {
              set({
                error: schema.message,
                ...(schema.disconnected
                  ? { connected: false, schema: undefined, ...emptyResults }
                  : {})
              })
            } else {
              set({ connected: false, schema: undefined, ...emptyResults })
            }
          }
        } else {
          set({ schema: response, connected: true })
        }
      }
    } catch (error) {
      set({ error: String(error) })
    } finally {
      set({ busy: undefined })
    }
  }
  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    select,
    chooseSource() {
      set({ picking: true })
    },
    offerSql(text: string) {
      if (state.connected && !state.busy && !state.review && !state.sql.trim()) {
        set({ sql: text, incoming: undefined, picking: false })
      } else {
        set({ incoming: text, picking: !state.connected })
      }
    },
    acceptSql() {
      if (state.connected && !state.busy && !state.review && state.incoming) {
        set({ sql: state.incoming, incoming: undefined })
      }
    },
    dismissOffer() {
      set({ incoming: undefined, picking: false })
    },
    update(source: DataSource) {
      save([source, ...state.sources.filter((item) => item.id !== source.id)], source.id)
    },
    remove() {
      const next = state.sources.filter((item) => item.id !== state.selected)
      save(next, next[0]?.id)
    },
    reveal(target: SchemaTarget) {
      set({ target })
    },
    clearHistory() {
      if (state.selected) {
        histories.delete(state.selected)
      }
      set({ history: [] })
    },
    activate(active: number) {
      set({ active })
    },
    close(id: number) {
      if (state.transaction?.tab.id === id || state.busy === 'stage') {
        return
      }
      const tabs = state.tabs.filter((tab) => tab.id !== id)
      set({ tabs, active: state.active === id ? tabs[0]?.id : state.active })
    },
    page(id: number, page: number) {
      set({ tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, page } : tab)) })
    },
    change(sql: string) {
      set({ sql, review: undefined })
    },
    cancelReview() {
      set({ review: undefined })
    },
    run(sql: string, confirmed = false) {
      if (state.busy || state.transaction || !state.connected) {
        return
      }
      set({ sql })
      void perform({ action: 'execute', sql, confirmed })
    },
    preview(target: DatabaseTable) {
      if (!state.busy && !state.transaction && state.connected) {
        set({ sql: previewSql(target) })
        void perform({ action: 'preview', target })
      }
    },
    perform,
    async stop() {
      if (!state.busy || state.stopped) {
        return
      }
      set({ stopped: true })
      try {
        await api.request(scope, { action: 'stop' })
      } catch (error) {
        set({ error: String(error) })
      }
    }
  }
}

export type DatabaseSession = ReturnType<typeof createSession>
const sessions = new Map<string, DatabaseSession>()
export function databaseSession(api: DatabaseApi, scope: DatabaseScope): DatabaseSession {
  const key = JSON.stringify(['orca.database.v1', scope.worktreeId, scope.projectRoot])
  let session = sessions.get(key)
  if (!session) {
    session = createSession(api, scope, key)
    sessions.set(key, session)
  }
  return session
}

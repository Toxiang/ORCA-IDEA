import { Database, Square, X } from 'lucide-react'
import { RunSql, SqlConsole } from '@/assets/idea-actions/database'
import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { DATABASE_ROWS, type DatabaseApi } from '../../../../shared/database'
import { DataSourceDialog } from './DataSourceDialog'
import { PendingEdit, EditOutcome } from './DatabaseEdit'
import { DatabaseResults, QueryHistory } from './DatabaseResults'
import { databaseSession } from './database-session'
import { closeDatabaseWorkbench } from './database-workbench-state'

export function DatabaseWorkbench({
  scopeKey,
  worktreeId,
  projectRoot,
  api
}: {
  scopeKey: string
  worktreeId: string
  projectRoot: string
  api: DatabaseApi
}): React.JSX.Element {
  const t = useTranslate()
  const session = databaseSession(api, { worktreeId, projectRoot })
  const state = useSyncExternalStore(session.subscribe, session.read)
  const [dialog, setDialog] = useState<'add' | 'edit' | 'remove' | 'password'>()
  const [password, setPassword] = useState('')
  const {
    sources,
    selected,
    busy,
    connected,
    sql,
    error,
    tabs,
    active,
    review,
    stopped,
    transaction,
    outcome
  } = state
  const source = sources.find((item) => item.id === selected)
  const blocked = !!busy || !!transaction
  const locked = !!busy || connected
  const location =
    source?.engine === 'sqlite'
      ? source.file
      : source
        ? `${source.user} @ ${source.host}:${source.port}/${source.database}`
        : ''
  const editLocation = source ? `${source.name} · ${location}` : location
  const close = (): void => {
    session.cancelReview()
    closeDatabaseWorkbench(scopeKey)
  }
  const closeDialog = (): void => {
    setPassword('')
    setDialog(undefined)
    session.cancelReview()
  }
  const connect = (): void => {
    if (source) {
      void session.perform({ action: 'connect', source, password })
    }
    closeDialog()
  }
  const runSql = (): void => {
    if (connected && !blocked && sql.trim()) {
      session.run(sql)
    }
  }
  const stopButton = (
    <Button variant="outline" size="xs" disabled={stopped} onClick={() => void session.stop()}>
      <Square aria-hidden />
      {t('database.stop', 'Stop')}
    </Button>
  )

  return (
    <section
      data-database-workbench=""
      aria-label={t('database.workbench', 'SQL workbench')}
      className="absolute inset-0 z-30 flex min-h-0 min-w-0 flex-col bg-background"
    >
      <header className="flex h-(--app-header-height) min-h-(--app-header-height) shrink-0 items-center gap-2 border-b border-border px-3">
        <SqlConsole className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <h2 className="min-w-0 max-w-56 truncate text-xs font-medium">
          {source?.name ?? t('database.workbench', 'SQL workbench')}
        </h2>
        <span className="min-w-0 flex-1 truncate font-mono text-2xs text-muted-foreground">
          {location}
        </span>
        {transaction && (
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
            {t('database.pendingTransaction', 'Pending edit')}
          </span>
        )}
        {busy && (
          <span role="status" className="shrink-0 text-2xs text-muted-foreground">
            {t('database.busy', 'Working…')}
          </span>
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label={t('database.closeWorkbench', 'Close SQL workbench')}
          className="text-muted-foreground"
          onClick={close}
        >
          <X aria-hidden />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
        {(transaction ||
          outcome ||
          state.picking ||
          state.incoming ||
          error ||
          (stopped && !busy)) && (
          <div className="scrollbar-sleek flex max-h-[42%] shrink-0 flex-col gap-1.5 overflow-y-auto">
            {transaction && (
              <PendingEdit
                transaction={transaction}
                location={editLocation}
                session={session}
                busy={!!busy}
              />
            )}
            {outcome && <EditOutcome outcome={outcome} />}
            {(state.picking || state.incoming) && (
              <div className="grid min-w-0 grid-cols-1 gap-1.5 rounded-md border border-border bg-muted p-2 text-xs">
                {state.picking && (
                  <p>
                    {connected
                      ? t(
                          'database.switchTarget',
                          'SQL uses this connection. Disconnect to switch sources.'
                        )
                      : t(
                          'database.connectTarget',
                          'Choose and connect a data source for SQL completion and navigation.'
                        )}
                  </p>
                )}
                {state.incoming && (
                  <pre className="scrollbar-sleek max-h-24 overflow-auto font-mono text-xs whitespace-pre-wrap break-all select-text">
                    {state.incoming}
                  </pre>
                )}
                <div className="flex flex-wrap justify-end gap-1">
                  <Button size="xs" variant="ghost" onClick={session.dismissOffer}>
                    {t('database.cancel', 'Cancel')}
                  </Button>
                  {state.incoming && (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!connected || !!busy || !!review}
                      onClick={session.acceptSql}
                    >
                      {sql.trim()
                        ? t('database.replaceSql', 'Replace console text')
                        : t('database.insertSql', 'Fill console')}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="max-h-28 overflow-auto rounded-md border border-destructive/40 bg-muted px-2 py-1.5 text-xs break-all text-destructive select-text"
              >
                {error}
              </p>
            )}
            {stopped && !busy && (
              <p role="status" className="px-1 text-xs text-muted-foreground">
                {connected
                  ? t('database.stopped', 'Stopped.')
                  : t('database.closed', 'Stopped. Reconnect to run another query.')}
              </p>
            )}
          </div>
        )}
        {connected && source ? (
          <>
            <div className="flex shrink-0 flex-col overflow-hidden rounded-md border border-border">
              <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1">
                <label htmlFor="db-sql" className="text-xs font-medium">
                  SQL
                </label>
                <span className="mr-auto truncate text-2xs text-muted-foreground">
                  {t('database.limit', 'Up to {{count}} rows', { count: DATABASE_ROWS })}
                </span>
                <QueryHistory session={session} history={state.history} disabled={!!busy} />
                {busy === 'execute' ? (
                  stopButton
                ) : (
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={blocked || !sql.trim()}
                    onClick={runSql}
                  >
                    <RunSql aria-hidden />
                    {t('database.run', 'Run')}
                  </Button>
                )}
              </div>
              <Textarea
                id="db-sql"
                variant="code"
                className="min-h-24 resize-y rounded-none border-0 font-mono text-xs shadow-none focus-visible:ring-0 md:text-xs"
                aria-label="SQL"
                placeholder="SELECT …"
                value={sql}
                readOnly={!!busy}
                onChange={(event) => session.change(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault()
                    event.stopPropagation()
                    runSql()
                  }
                }}
                spellCheck={false}
              />
            </div>
            {active !== undefined ? (
              <div
                data-database-workbench-results=""
                className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border"
              >
                <DatabaseResults
                  session={session}
                  tabs={tabs}
                  active={active}
                  location={editLocation}
                  blocked={blocked}
                />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-md border border-dashed border-border px-4 text-center text-xs text-muted-foreground">
                {t(
                  'database.workbenchEmpty',
                  'Write SQL above or preview a table from the Database tree.'
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border px-4 text-center text-xs text-muted-foreground">
            <Database className="size-6 text-muted-foreground/60" aria-hidden />
            <p>
              {t(
                'database.workbenchDisconnected',
                'Connect a data source in the Database tool window, then run SQL and inspect results here.'
              )}
            </p>
            {source && !connected && (
              <Button
                size="xs"
                variant="secondary"
                disabled={!!busy || locked}
                onClick={() => (source.engine === 'sqlite' ? connect() : setDialog('password'))}
              >
                {t('database.connect', 'Connect')}
              </Button>
            )}
          </div>
        )}
      </div>
      {(dialog === 'add' || dialog === 'edit') && (
        <DataSourceDialog
          source={dialog === 'edit' ? source : undefined}
          onSave={session.update}
          close={closeDialog}
        />
      )}
      {source && (dialog === 'password' || dialog === 'remove' || review) && (
        <Dialog open onOpenChange={(open) => !open && closeDialog()}>
          <DialogContent surface="security" scrollable>
            <DialogHeader>
              <DialogTitle>
                {review
                  ? t('database.confirm', 'Allow changes to this database?')
                  : dialog === 'password'
                    ? t('database.connect', 'Connect')
                    : t('database.remove', 'Remove data source')}{' '}
                · {source.name}
              </DialogTitle>
              <DialogDescription>
                {review
                  ? t(
                      'database.warning',
                      'This statement may permanently change data or schema, including all rows. The affected count is unknown until execution. Check the target and SQL.'
                    )
                  : dialog === 'password'
                    ? t('database.passwordInfo', 'The password is used for this connection only.')
                    : t(
                        'database.removeHint',
                        'This removes only the saved connection. The database will be kept.'
                      )}
              </DialogDescription>
            </DialogHeader>
            <code className="text-xs break-all">{location}</code>
            {review ? (
              <pre className="scrollbar-sleek max-h-52 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-all select-text">
                {review}
              </pre>
            ) : (
              dialog === 'password' && (
                <Input
                  type="password"
                  autoComplete="off"
                  aria-label={t('database.password', 'Password')}
                  placeholder={t('database.password', 'Password')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )
            )}
            <DialogFooter>
              <Button variant="outline" onClick={closeDialog}>
                {t('database.cancel', 'Cancel')}
              </Button>
              {review ? (
                <Button variant="destructive" onClick={() => session.run(review, true)}>
                  {t('database.approve', 'Confirm and run')}
                </Button>
              ) : dialog === 'password' ? (
                <Button onClick={connect}>{t('database.connect', 'Connect')}</Button>
              ) : (
                <Button
                  variant="destructive"
                  onClick={() => {
                    session.remove()
                    closeDialog()
                  }}
                >
                  {t('database.remove', 'Remove data source')}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}

import { Database, Plus, Square, Trash2, Unplug } from 'lucide-react'
import {
  DataSourceSettings,
  ConnectSource,
  ReloadSchema,
  SqlConsole
} from '@/assets/idea-actions/database'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { DataSourceDialog } from './DataSourceDialog'
import { DatabaseObjectTree, Tool } from './DatabaseViews'
import { databaseSession, type DatabaseSession } from './database-session'
import {
  databaseScopeKey,
  openDatabaseWorkbench,
  useDatabaseWorkbenchOpen
} from './database-workbench-state'

export default function DatabasePanel(): React.JSX.Element | null {
  const { supported, config, worktreeId, projectRoot } = useJavaWorkspace()
  const api = window.api.database
  if (!supported || config.mode !== 'java' || !worktreeId || !api) {
    return null
  }
  const scopeKey = databaseScopeKey(worktreeId, projectRoot)
  return (
    <WorkspaceDatabase
      key={scopeKey}
      scopeKey={scopeKey}
      session={databaseSession(api, { worktreeId, projectRoot })}
    />
  )
}

function WorkspaceDatabase({
  scopeKey,
  session
}: {
  scopeKey: string
  session: DatabaseSession
}): React.JSX.Element {
  const t = useTranslate()
  const [dialog, setDialog] = useState<'add' | 'edit' | 'remove' | 'password'>()
  const [password, setPassword] = useState('')
  const state = useSyncExternalStore(session.subscribe, session.read)
  const { sources, selected, busy, connected, schema, error, transaction, stopped } = state
  const source = sources.find((item) => item.id === selected)
  const locked = !!busy || connected
  const blocked = !!busy || !!transaction
  const editing =
    busy === 'stage' || busy === 'commit' || busy === 'rollback' || busy === 'disconnect'
  const workbenchOpen = useDatabaseWorkbenchOpen(scopeKey)
  useEffect(() => {
    if (state.picking || state.incoming) {
      openDatabaseWorkbench(scopeKey)
    }
  }, [state.picking, state.incoming, scopeKey])
  const close = (): void => {
    setPassword('')
    setDialog(undefined)
    session.cancelReview()
  }
  const connect = (): void => {
    if (source) {
      void session.perform({ action: 'connect', source, password })
    }
    close()
  }
  const add = t('database.add', 'Add data source')
  const connectLabel = t('database.connect', 'Connect')
  const remove = t('database.remove', 'Remove data source')
  const openWorkbenchLabel = t('database.openWorkbench', 'SQL workbench')
  const location =
    source?.engine === 'sqlite'
      ? source.file
      : source
        ? `${source.user} @ ${source.host}:${source.port}/${source.database}`
        : ''
  return (
    <section
      data-database-panel=""
      aria-label={t('database.title', 'Database')}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
    >
      <div
        role="toolbar"
        aria-label={t('database.toolbar', 'Database actions')}
        data-database-toolbar=""
        className="flex shrink-0 items-center gap-0.5 border-b border-border px-2 py-1"
      >
        <Tool icon={Plus} label={add} disabled={locked} action={() => setDialog('add')} />
        <Tool
          icon={DataSourceSettings}
          label={t('database.edit', 'Edit data source')}
          disabled={locked || !source}
          action={() => setDialog('edit')}
        />
        <Tool
          icon={Trash2}
          label={remove}
          disabled={locked || !source}
          action={() => setDialog('remove')}
        />
        <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        {busy && !editing && busy !== 'execute' ? (
          <Tool
            icon={Square}
            label={t('database.stop', 'Stop')}
            disabled={stopped}
            action={() => void session.stop()}
          />
        ) : connected ? (
          <Tool
            icon={Unplug}
            label={
              transaction
                ? t('database.disconnectPending', 'Roll back & disconnect')
                : t('database.disconnect', 'Disconnect')
            }
            disabled={!!busy}
            action={() => void session.perform({ action: 'disconnect' })}
          />
        ) : (
          <Tool
            icon={ConnectSource}
            label={connectLabel}
            disabled={!source || !!busy}
            action={() => (source?.engine === 'sqlite' ? connect() : setDialog('password'))}
          />
        )}
        <Tool
          icon={ReloadSchema}
          label={t('database.refresh', 'Refresh schema')}
          disabled={!connected || blocked}
          action={() => void session.perform({ action: 'schema' })}
        />
        <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <Tool
          icon={SqlConsole}
          label={openWorkbenchLabel}
          disabled={!source}
          action={() => openDatabaseWorkbench(scopeKey)}
        />
      </div>
      {sources.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-3 py-4 text-center text-xs text-muted-foreground">
          <Database className="size-6 text-muted-foreground/60" aria-hidden />
          <p>
            {t(
              'database.intro',
              'Connect a SQLite file, MySQL or PostgreSQL database to this workspace.'
            )}
          </p>
          <Button size="sm" variant="outline" onClick={() => setDialog('add')}>
            <Plus aria-hidden />
            {add}
          </Button>
        </div>
      ) : (
        <>
          {transaction && !workbenchOpen && (
            <div className="mx-2 mt-1.5 flex shrink-0 items-center gap-2 rounded-md border border-border bg-muted px-2 py-1.5 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {t('database.pendingTransaction', 'Pending edit')}
              </span>
              <Button size="xs" variant="secondary" onClick={() => openDatabaseWorkbench(scopeKey)}>
                {openWorkbenchLabel}
              </Button>
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="scrollbar-sleek mx-2 mt-1.5 max-h-24 shrink-0 overflow-auto rounded-md border border-destructive/40 bg-muted px-2 py-1.5 text-xs break-all text-destructive select-text"
            >
              {error}
            </p>
          )}
          {stopped && !busy && (
            <p role="status" className="px-2 pt-1.5 text-2xs text-muted-foreground">
              {connected
                ? t('database.stopped', 'Stopped.')
                : t('database.closed', 'Stopped. Reconnect to run another query.')}
            </p>
          )}
          {busy && busy !== 'execute' && (
            <p role="status" className="px-2 pt-1.5 text-2xs text-muted-foreground">
              {t('database.busy', 'Working…')}
            </p>
          )}
          <DatabaseObjectTree
            sources={sources}
            selected={selected ?? null}
            connected={connected}
            schema={schema ?? null}
            target={state.target}
            disabled={blocked}
            loadingSchema={busy === 'schema' || busy === 'connect'}
            onSelectSource={(id) => {
              if (!locked) {
                session.select(id)
              }
            }}
            onPreview={(table) => {
              if (!blocked && connected) {
                session.preview(table)
                openDatabaseWorkbench(scopeKey)
              }
            }}
          />
        </>
      )}
      {(dialog === 'add' || dialog === 'edit') && (
        <DataSourceDialog
          source={dialog === 'edit' ? source : undefined}
          onSave={session.update}
          close={close}
        />
      )}
      {source && (dialog === 'password' || dialog === 'remove') && (
        <Dialog open onOpenChange={(open) => !open && close()}>
          <DialogContent surface="security" scrollable>
            <DialogHeader>
              <DialogTitle>
                {dialog === 'password' ? connectLabel : remove} · {source.name}
              </DialogTitle>
              <DialogDescription>
                {dialog === 'password'
                  ? t('database.passwordInfo', 'The password is used for this connection only.')
                  : t(
                      'database.removeHint',
                      'This removes only the saved connection. The database will be kept.'
                    )}
              </DialogDescription>
            </DialogHeader>
            <code className="text-xs break-all">{location}</code>
            {dialog === 'password' && (
              <Input
                type="password"
                autoComplete="off"
                aria-label={t('database.password', 'Password')}
                placeholder={t('database.password', 'Password')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
            <DialogFooter>
              <Button variant="outline" onClick={close}>
                {t('database.cancel', 'Cancel')}
              </Button>
              {dialog === 'password' ? (
                <Button onClick={connect}>{connectLabel}</Button>
              ) : (
                <Button
                  variant="destructive"
                  onClick={() => {
                    session.remove()
                    close()
                  }}
                >
                  {remove}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}

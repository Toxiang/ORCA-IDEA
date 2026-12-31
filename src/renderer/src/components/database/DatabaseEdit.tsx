import { CommitChanges, RollbackChanges } from '@/assets/idea-actions/database'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { DatabaseSession, DatabaseTransaction, ResultTab } from './database-session'
import type { State } from './database-state'

export function EditOutcome({ outcome }: { outcome: NonNullable<State['outcome']> }) {
  const t = useTranslate()
  return (
    <p role="status" className="text-xs">
      {outcome === 'committed'
        ? t('database.committed', 'Change committed.')
        : outcome === 'rolledBack'
          ? t('database.rolledBack', 'Change rolled back.')
          : t(
              'database.conflict',
              'Row or schema changed. Nothing was saved. Preview the table again.'
            )}
    </p>
  )
}

type Field = { tab: ResultTab; row: number; column: number }

function EditTarget({ tab, row, column, location }: Field & { location: string }) {
  const t = useTranslate()
  const { result, table } = tab
  const keys = result.grid?.keys.map(
    (i) => `${result.columns[i]} = ${JSON.stringify(result.rows[row][i])}`
  )
  return (
    <div className="scrollbar-sleek max-h-28 overflow-auto text-xs break-all select-text">
      <div className="font-mono">{location}</div>
      <div className="font-mono font-medium">
        {table?.schema}.{table?.table} · {result.columns[column]}
      </div>
      <span className="text-muted-foreground">{t('database.primaryKey', 'Primary key')} </span>
      <code>{keys?.join(', ')}</code>
    </div>
  )
}

function literal(value: string | null) {
  return value === null ? 'NULL' : JSON.stringify(value)
}

export function EditField({
  tab,
  row,
  column,
  location,
  session,
  close
}: Field & {
  location: string
  session: DatabaseSession
  close: () => void
}) {
  const t = useTranslate()
  const old = tab.result.rows[row][column]
  const [draft, setDraft] = useState(old ?? '')
  const [empty, setEmpty] = useState(false)
  const value = empty ? null : draft
  const token = tab.result.grid?.token
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent surface="security" size="review" scrollable>
        <DialogHeader>
          <DialogTitle>{t('database.editField', 'Edit field')}</DialogTitle>
          <DialogDescription>
            {t(
              'database.stageHint',
              'Stage one field in a transaction. Review the stored value before committing. Disconnecting rolls back the change.'
            )}
          </DialogDescription>
        </DialogHeader>
        <EditTarget tab={tab} row={row} column={column} location={location} />
        <div className="space-y-2">
          <div className="text-xs font-medium">{t('database.before', 'Old value')}</div>
          <pre className="scrollbar-sleek max-h-32 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap break-all select-text">
            {literal(old)}
          </pre>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="db-new-value">{t('database.after', 'New value')}</Label>
            <Label className="flex items-center gap-1.5 text-xs">
              <Checkbox
                size="sm"
                checked={empty}
                onCheckedChange={(checked) => setEmpty(checked === true)}
              />
              {t('database.setNull', 'Set NULL')}
            </Label>
          </div>
          <Textarea
            id="db-new-value"
            variant="code"
            disabled={empty}
            value={empty ? 'NULL' : draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            className="scrollbar-sleek max-h-48"
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            {t('database.cancel', 'Cancel')}
          </Button>
          <Button
            disabled={
              !token || old === value || value?.includes('\0') || (value?.length ?? 0) > 2_000_000
            }
            onClick={() => {
              if (token) {
                void session.perform({ action: 'stage', token, row, column, value })
                close()
              }
            }}
          >
            {t('database.stage', 'Stage change')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PendingEdit({
  transaction,
  location,
  session,
  busy
}: {
  transaction: DatabaseTransaction
  location: string
  session: DatabaseSession
  busy: boolean
}) {
  const t = useTranslate()
  const { tab, row, column, value, token } = transaction
  return (
    <div className="space-y-2 rounded-md border border-border p-2 text-xs">
      <p role="status" className="font-medium">
        {t('database.pending', 'Uncommitted · Disconnect rolls back')}
      </p>
      <EditTarget tab={tab} row={row} column={column} location={location} />
      <div className="scrollbar-sleek max-h-28 overflow-auto font-mono whitespace-pre-wrap break-all select-text">
        <div>
          <span className="font-sans text-muted-foreground">
            {t('database.before', 'Old value')}{' '}
          </span>
          {literal(tab.result.rows[row][column])}
        </div>
        <div>
          <span className="font-sans text-muted-foreground">
            {t('database.stored', 'Stored value')}{' '}
          </span>
          {literal(value)}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-1">
        <Button
          variant="outline"
          size="xs"
          disabled={busy}
          onClick={() => void session.perform({ action: 'rollback', token })}
        >
          <RollbackChanges aria-hidden />
          {t('database.rollback', 'Roll back')}
        </Button>
        <Button
          size="xs"
          disabled={busy}
          onClick={() => void session.perform({ action: 'commit', token })}
        >
          <CommitChanges aria-hidden />
          {t('database.commit', 'Commit')}
        </Button>
      </div>
    </div>
  )
}

import { ChevronLeft, ChevronRight, Copy, Download, History, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { saveNativeChatAttachment } from '@/components/native-chat/media/files/native-chat-attachment-save'
import { useTranslate } from '@/i18n/use-translate'
import { copyClipboardText } from '@/lib/clipboard/copy-clipboard-text'
import { DATABASE_PAGE_SIZE } from '../../../../shared/database'
import type { DatabaseSession, ResultTab } from './database-session'
import { resultCsv } from './result-csv'
import { EditField } from './DatabaseEdit'

export function QueryHistory({
  session,
  history,
  disabled
}: {
  session: DatabaseSession
  history: string[]
  disabled: boolean
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const label = t('database.history', 'SQL history')
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        title={label}
        aria-label={label}
        disabled={disabled || !history.length}
        onClick={() => setOpen(true)}
      >
        <History aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="list" scrollable>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {t(
                'database.historyInfo',
                'Last 40 successful statements for this source in this session. Select to edit without running.'
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="scrollbar-sleek max-h-[50vh] overflow-auto">
            {history.map((text) => (
              <Button
                key={text}
                variant="ghost"
                size="sm"
                className="h-auto w-full justify-start py-2 text-left font-mono text-xs whitespace-pre-wrap break-all"
                onClick={() => {
                  session.change(text)
                  setOpen(false)
                }}
              >
                <span className="line-clamp-3">{text}</span>
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              session.clearHistory()
              setOpen(false)
            }}
          >
            {t('database.clearHistory', 'Clear history')}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function DatabaseResults({
  session,
  tabs,
  active,
  location,
  blocked
}: {
  session: DatabaseSession
  tabs: ResultTab[]
  active: number
  location: string
  blocked: boolean
}) {
  const t = useTranslate()
  const tab = tabs.find((item) => item.id === active)
  if (!tab) {
    return null
  }
  return (
    <>
      <div className="scrollbar-sleek flex shrink-0 gap-1 overflow-x-auto px-2 pt-1.5">
        {tabs.map((item) => (
          <div
            key={item.id}
            className="flex shrink-0 items-center rounded-md data-[active=true]:bg-muted"
            data-active={active === item.id}
          >
            <Button
              variant="ghost"
              size="xs"
              aria-pressed={active === item.id}
              title={item.sql}
              onClick={() => session.activate(item.id)}
            >
              {t('database.result', 'Result {{id}}', { id: item.id })}
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('database.closeResult', 'Close result {{id}}', { id: item.id })}
              disabled={blocked}
              onClick={() => session.close(item.id)}
            >
              <X aria-hidden />
            </Button>
          </div>
        ))}
      </div>
      <ResultTable
        key={tab.result.grid?.token ?? tab.id}
        tab={tab}
        session={session}
        location={location}
        blocked={blocked}
      />
    </>
  )
}

function ResultTable({
  tab,
  session,
  location,
  blocked
}: {
  tab: ResultTab
  session: DatabaseSession
  location: string
  blocked: boolean
}) {
  const t = useTranslate()
  const [cell, setCell] = useState<{
    column: number
    row: number
    value: string | null
    edit?: boolean
  }>()
  const [saving, setSaving] = useState(false)
  const { id, result, page } = tab
  const { grid } = result
  const canEdit = (row: number, col: number) =>
    !blocked &&
    !!grid?.writable.includes(col) &&
    grid.keys.every((index) => result.rows[row][index] !== null)
  const start = page * DATABASE_PAGE_SIZE
  const end = Math.min(start + DATABASE_PAGE_SIZE, result.rows.length)
  const keys = result.columns.map((column, index) => `${column}-${index}`)
  const rows = result.rows.slice(start, end).map((row, i) => ({ row, number: start + i + 1 }))
  const label = t('database.export', 'Export all {{count}} loaded rows as CSV', {
    count: result.rows.length
  })
  const save = async () => {
    setSaving(true)
    try {
      await saveNativeChatAttachment(`result-${id}.csv`, resultCsv(result))
    } catch (error) {
      toast.error(t('database.saveFailed', 'CSV export failed'), { description: String(error) })
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-1 px-2 py-1 text-xs text-muted-foreground">
        {result.changes !== undefined ? (
          <span role="status">
            {t('database.changes', 'Rows affected · {{count}}', { count: result.changes })}
          </span>
        ) : (
          <>
            <Button
              size="icon-xs"
              variant="ghost"
              disabled={!page}
              aria-label={t('database.previous', 'Previous page')}
              onClick={() => session.page(id, page - 1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span role="status" className="tabular-nums">
              {end
                ? `${start + 1}–${end} / ${result.rows.length}`
                : t('database.rows', 'Rows · {{count}}', { count: 0 })}
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              disabled={end >= result.rows.length}
              aria-label={t('database.next', 'Next page')}
              onClick={() => session.page(id, page + 1)}
            >
              <ChevronRight aria-hidden />
            </Button>
            <Button
              size="xs"
              className="ml-auto"
              variant="ghost"
              aria-label={label}
              title={label}
              disabled={saving}
              onClick={() => void save()}
            >
              <Download aria-hidden />
              CSV
            </Button>
          </>
        )}
        {result.truncated && (
          <span className="w-full px-1">
            {t('database.limited', 'Row or size limit reached. CSV includes only loaded rows.')}
          </span>
        )}
        {result.columns.length > 0 && (
          <span className="w-full px-1">
            {grid
              ? blocked
                ? t('database.snapshot', 'Preview before changes')
                : t('database.editHint', 'Select a field marked with a pencil to edit it.')
              : t(
                  'database.readOnly',
                  'Read-only · Preview a base table with a primary key to edit supported fields.'
                )}
          </span>
        )}
      </div>
      {keys.length > 0 && (
        <div
          key={page}
          className="scrollbar-sleek min-h-24 flex-1 overflow-auto border-t border-border"
        >
          <table className="w-full select-text text-left font-mono text-xs whitespace-nowrap">
            <thead className="sticky top-0 bg-muted">
              <tr>
                {result.columns.map((column, index) => (
                  <th
                    key={keys[index]}
                    className="max-w-64 truncate border-r border-border px-2 py-1.5 font-medium"
                    title={column}
                  >
                    {grid?.writable.includes(index) && (
                      <Pencil aria-hidden className="mr-1 inline size-3 text-muted-foreground" />
                    )}
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ row, number }) => (
                <tr key={number} className="border-b border-border hover:bg-accent">
                  {row.map((value, col) => (
                    <td
                      key={keys[col]}
                      title={value ?? undefined}
                      className="max-w-64 border-r border-border"
                    >
                      <button
                        type="button"
                        className="block min-h-6 w-full max-w-64 cursor-pointer truncate px-2 py-1 text-left hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
                        aria-label={t('database.field', 'View {{column}} · Row {{row}}', {
                          column: result.columns[col],
                          row: number
                        })}
                        onClick={() => setCell({ column: col, row: number - 1, value })}
                      >
                        {value === null ? (
                          <span className="text-muted-foreground italic">NULL</span>
                        ) : (
                          value
                        )}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cell?.edit && canEdit(cell.row, cell.column) ? (
        <EditField
          tab={tab}
          row={cell.row}
          column={cell.column}
          location={location}
          session={session}
          close={() => setCell(undefined)}
        />
      ) : (
        cell && (
          <Dialog open onOpenChange={(open) => !open && setCell(undefined)}>
            <DialogContent size="review" scrollable>
              <DialogHeader>
                <DialogTitle>
                  {t('database.field', 'View {{column}} · Row {{row}}', {
                    column: result.columns[cell.column],
                    row: cell.row + 1
                  })}
                </DialogTitle>
                <DialogDescription>
                  {t('database.characters', 'Full text · {{count}} characters', {
                    count: Array.from(cell.value ?? '').length
                  })}
                </DialogDescription>
              </DialogHeader>
              <pre className="scrollbar-sleek max-h-[55vh] overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap break-all select-text">
                {cell.value ?? 'NULL'}
              </pre>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={cell.value === null}
                  onClick={() =>
                    void copyClipboardText({
                      text: cell.value ?? '',
                      successMessage: t('database.copied', 'Copied'),
                      failureMessage: t('database.copyFailed', 'Could not copy the full value')
                    })
                  }
                >
                  <Copy aria-hidden />
                  {t('database.copy', 'Copy full value')}
                </Button>
                {canEdit(cell.row, cell.column) && (
                  <Button size="sm" onClick={() => setCell({ ...cell, edit: true })}>
                    <Pencil aria-hidden />
                    {t('database.editField', 'Edit field')}
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )
      )}
    </>
  )
}

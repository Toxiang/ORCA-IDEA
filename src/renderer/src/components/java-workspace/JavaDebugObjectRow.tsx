import { ChevronRight, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  JavaRunView,
  JavaVariable,
  JavaVariablePage
} from '../../../../shared/java-navigation/java-run'

export type JavaVariableExpand = JavaRunView['expand']
export type JavaVariableListRenderer = (variables: JavaVariable[]) => React.ReactNode

export function JavaObjectRow({
  reference,
  expand,
  renderList,
  content,
  actions
}: {
  reference: number
  expand: JavaVariableExpand
  renderList: JavaVariableListRenderer
  content: React.ReactNode
  actions: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState<JavaVariablePage>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function loadPage(): Promise<void> {
    if (busy) {
      return
    }
    setBusy(true)
    setError('')
    try {
      const previous = page?.variables ?? []
      const next = await expand(reference, previous.length)
      setPage({ variables: [...previous, ...next.variables], more: next.more })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex min-h-6 items-start gap-1 py-0.5 pr-1">
        <Button
          variant="ghost-inset"
          size="xs"
          aria-expanded={open}
          className="h-auto min-h-6 min-w-0 flex-1 justify-start gap-1 px-1 py-1 text-left font-normal"
          onClick={() => {
            setOpen(!open)
            if (!open && !page) {
              void loadPage()
            }
          }}
        >
          <ChevronRight
            className={open ? 'size-4 shrink-0 rotate-90' : 'size-4 shrink-0'}
            aria-hidden
          />
          {content}
        </Button>
        {actions}
      </div>
      {open && (
        <div className="ml-3 border-l border-border pl-1">
          {page && renderList(page.variables)}
          {busy ? (
            <p
              role="status"
              className="flex items-center gap-1 px-2 py-1 font-sans text-muted-foreground"
            >
              <LoaderCircle className="size-3 animate-spin" aria-hidden />
              {t('javaRun.inspect.loading', 'Loading…')}
            </p>
          ) : error || page?.more ? (
            <div className="flex flex-wrap items-center gap-1 px-1 font-sans">
              {error && (
                <span role="alert" className="min-w-0 break-words text-destructive">
                  {error}
                </span>
              )}
              <Button size="xs" variant="ghost-inset" onClick={() => void loadPage()}>
                {error
                  ? t('javaRun.inspect.retry', 'Retry')
                  : t('javaRun.inspect.more', 'Load more')}
              </Button>
            </div>
          ) : page?.variables.length === 0 ? (
            <p className="px-2 py-1 font-sans text-muted-foreground">
              {t('javaRun.inspect.empty', 'No fields or elements.')}
            </p>
          ) : null}
        </div>
      )}
    </>
  )
}

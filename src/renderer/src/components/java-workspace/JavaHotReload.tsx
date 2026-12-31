import { CircleAlert, CircleCheck, LoaderCircle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaReload, JavaRunView } from '../../../../shared/java-navigation/java-run'

export function JavaHotReload({
  authorized,
  pending,
  reload,
  result
}: {
  authorized: boolean
  pending: boolean
  reload: JavaRunView['reload']
  result?: JavaReload
}): React.JSX.Element {
  const t = useTranslate()
  const [requesting, setRequesting] = useState(false)
  const [error, setError] = useState('')
  const busy = requesting || result?.status === 'running'
  const disabled = !authorized || pending || busy
  const failed = Boolean(error) || result?.status === 'failed'
  const message = error || result?.message
  const label = t('javaRun.reload.action', 'Hot swap')
  const outcome = failed
    ? t('javaRun.reload.failed', 'Hot swap failed')
    : t('javaRun.reload.success', 'Hot swap complete')
  const hint = authorized
    ? t('javaRun.reload.hint', 'Compile saved changes and reload classes in this debug session.')
    : t('javaRun.reload.authorize', 'Authorize this workspace to compile and reload classes.')

  async function hotSwap(): Promise<void> {
    if (disabled) {
      return
    }
    setRequesting(true)
    setError('')
    try {
      await reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setRequesting(false)
    }
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="xs"
            variant="outline"
            aria-disabled={disabled}
            aria-busy={busy}
            onClick={() => void hotSwap()}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden />
            ) : (
              <RefreshCw aria-hidden />
            )}
            {busy ? t('javaRun.reload.running', 'Reloading…') : label}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
      </Tooltip>
      {!busy && (result || error) && (
        <div
          role={failed ? 'alert' : 'status'}
          data-failed={failed}
          className="flex min-w-0 basis-full items-start gap-1 px-1 text-xs text-muted-foreground data-[failed=true]:text-destructive"
        >
          {failed ? (
            <CircleAlert className="size-4 shrink-0" aria-hidden />
          ) : (
            <CircleCheck className="size-4 shrink-0" aria-hidden />
          )}
          <span className="scrollbar-sleek max-h-12 min-w-0 overflow-y-auto break-words whitespace-pre-wrap select-text">
            {outcome}
            {message && ` · ${message}`}
          </span>
        </div>
      )}
    </>
  )
}

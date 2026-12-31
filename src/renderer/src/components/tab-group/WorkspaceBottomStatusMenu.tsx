import { Suspense, useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { useTranslate } from '@/i18n/use-translate'

const LazyWorkspaceBottomStatusPanel = lazy(() => import('./WorkspaceBottomStatusPanel'), {
  reloadKey: 'workspace-bottom-status-panel'
})

export function WorkspaceBottomStatusMenu(): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const hasOpened = useLatchedOpen(open)
  const label = t('workspaceBottomTools.more', 'More status and resources')
  const preload = (): void => {
    void import('./WorkspaceBottomStatusPanel').catch(() => {})
  }
  return (
    <Popover modal={false} open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-6 shrink-0 text-muted-foreground"
              data-workspace-status-overflow=""
              aria-label={label}
              onPointerEnter={preload}
              onFocus={preload}
            >
              <Ellipsis className="size-3.5" aria-hidden />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          {label}
        </TooltipContent>
      </Tooltip>
      {hasOpened ? (
        <Suspense fallback={null}>
          <LazyWorkspaceBottomStatusPanel />
        </Suspense>
      ) : null}
    </Popover>
  )
}

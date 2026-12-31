import React from 'react'
import { PanelsTopLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useStatusBarController } from '@/components/status-bar/composition/use-status-bar-controller'
import { StatusBarUsageArea } from '@/components/status-bar/StatusBarUsageArea'
import { ResourceUsageStatusSegment } from '@/components/status-bar/resources/ResourceUsageStatusSegment'
import { PortsStatusSegment } from '@/components/status-bar/host-connections/PortsStatusSegment'
import { SshStatusSegment } from '@/components/status-bar/host-connections/SshStatusSegment'
import { CaffeinateStatusSegment } from '@/components/status-bar/CaffeinateStatusSegment'
import { PetStatusSegment } from '@/components/status-bar/PetStatusSegment'
import { PluginStatusBarItems } from '@/components/status-bar/plugins/PluginStatusBarItems'
import { StatusBarAttentionPill } from '@/components/status-bar/attention/StatusBarAttentionPill'
import { WorkspaceCleanupStatusChip } from '@/components/workspace-cleanup/removal/run/WorkspaceCleanupStatusChip'
import { FloatingTerminalIconContextMenu } from '@/components/floating-terminal/trigger/FloatingTerminalIconContextMenu'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from '@/components/floating-terminal/workspace/floating-workspace-open-intent'
import { withShortcutHint } from '@/lib/keyboard/with-shortcut-hint'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'

function isNestedOverlayTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      '[data-radix-popper-content-wrapper], [role="menu"], [role="dialog"], [role="listbox"], [data-slot="popover-content"]'
    ) !== null
  )
}

export default function WorkspaceBottomStatusPanel(): React.JSX.Element | null {
  const t = useTranslate()
  const controller = useStatusBarController(false, true)
  if (!controller) {
    return null
  }
  return (
    <PopoverContent
      data-workspace-status-panel=""
      side="top"
      align="end"
      sideOffset={6}
      className="max-h-[min(36rem,calc(100vh-5rem))] w-[min(26rem,calc(100vw-1rem))] overflow-y-auto p-0 scrollbar-sleek"
      onOpenAutoFocus={(event) => event.preventDefault()}
      onInteractOutside={(event) => {
        if (isNestedOverlayTarget(event.target)) {
          event.preventDefault()
        }
      }}
      onPointerDownOutside={(event) => {
        if (isNestedOverlayTarget(event.target)) {
          event.preventDefault()
        }
      }}
    >
      <div className="flex flex-col divide-y divide-border/60">
        <section className="flex flex-col gap-2 p-3">
          <div className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('workspaceBottomTools.usage', 'Usage')}
          </div>
          <div className="flex min-w-0 items-center [&_[data-usage-area]]:min-w-0 [&_[data-usage-area]]:flex-none">
            <StatusBarUsageArea controller={controller} />
          </div>
        </section>
        <section className="flex flex-col gap-2 p-3">
          <div className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('workspaceBottomTools.resources', 'Resources and connections')}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ResourceUsageStatusSegment />
            <PortsStatusSegment />
            <SshStatusSegment />
            <CaffeinateStatusSegment />
            {controller.petEnabled ? <PetStatusSegment /> : null}
            {!isPairedWebClientWindow() ? (
              <>
                <PluginStatusBarItems alignment="left" />
                <PluginStatusBarItems alignment="right" />
              </>
            ) : null}
          </div>
        </section>
        <section className="flex flex-col gap-2 p-3">
          <div className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            {t('workspaceBottomTools.status', 'Status and alerts')}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WorkspaceCleanupStatusChip />
            <StatusBarAttentionPill />
            {controller.showFloatingTerminalToggle ? (
              <FloatingTerminalIconContextMenu currentLocation="status-bar" className="relative">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="xs-compact"
                      aria-label={controller.floatingTerminalActionLabel}
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent(TOGGLE_FLOATING_TERMINAL_EVENT))
                      }}
                    >
                      <PanelsTopLeft className="size-3.5" aria-hidden />
                      <span>{controller.floatingTerminalActionLabel}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    {withShortcutHint(
                      controller.floatingTerminalActionLabel,
                      controller.floatingTerminalShortcut
                    )}
                  </TooltipContent>
                </Tooltip>
              </FloatingTerminalIconContextMenu>
            ) : null}
          </div>
        </section>
      </div>
    </PopoverContent>
  )
}

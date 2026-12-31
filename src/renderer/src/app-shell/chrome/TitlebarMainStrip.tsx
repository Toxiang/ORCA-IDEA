import { Suspense } from 'react'
import { Minimize2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { TOGGLE_TERMINAL_PANE_EXPAND_EVENT } from '@/constants/terminal'
import { ActivityTitlebarControls } from '../../components/activity/ActivityTitlebarControls'
import { useAppStore } from '../../store/index'
import { selectActiveTerminalChromeState } from './active-terminal-chrome-selector'
import { hasCustomTitleBar } from './app-window-chrome'
import type { AppChromeLayout } from './use-app-chrome-layout'

const JavaRunToolbar = lazyWithRetry(() =>
  import('../../components/java-workspace/JavaRunToolbar').then((module) => ({
    default: module.JavaRunToolbar
  }))
)

function TitlebarJavaRunToolbar(): React.JSX.Element | null {
  const java = useJavaWorkspace()
  if (!java.supported || java.config.mode !== 'java' || !java.worktreeId) {
    return null
  }
  return (
    <Suspense fallback={null}>
      <JavaRunToolbar key={JSON.stringify([java.worktreeId, java.projectRoot])} />
    </Suspense>
  )
}

export function TitlebarMainStrip({ layout }: { layout: AppChromeLayout }): React.JSX.Element {
  const t = useTranslate()
  const handleToggleExpand = (): void => {
    const { effectiveActiveTabId } = selectActiveTerminalChromeState(useAppStore.getState())
    if (!effectiveActiveTabId) {
      return
    }
    window.dispatchEvent(
      new CustomEvent(TOGGLE_TERMINAL_PANE_EXPAND_EVENT, {
        detail: { tabId: effectiveActiveTabId }
      })
    )
  }

  return (
    <>
      {layout.activeView === 'activity' ? (
        <ActivityTitlebarControls />
      ) : layout.appRailVisible ? (
        <div className="flex min-w-3 flex-1 items-center justify-end self-stretch overflow-hidden">
          <TitlebarJavaRunToolbar />
        </div>
      ) : layout.creationLayoutActive ? null : (
        <div
          id="titlebar-tabs"
          className={`flex min-w-0 flex-1 self-stretch${!layout.workspaceChromeActive ? ' invisible pointer-events-none' : ''}`}
        />
      )}
      {layout.showTitlebarExpandButton && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="titlebar-icon-button"
              onClick={handleToggleExpand}
              aria-label={t('auto.App.c1cf0b0e4a', 'Collapse pane')}
              disabled={!layout.activeTabCanExpand}
            >
              <Minimize2 size={14} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {t('auto.App.c1cf0b0e4a', 'Collapse pane')}
          </TooltipContent>
        </Tooltip>
      )}
      {/* Reserve the custom window-controls overlay’s width. */}
      {hasCustomTitleBar && <div className="window-controls-titlebar-spacer" />}
    </>
  )
}

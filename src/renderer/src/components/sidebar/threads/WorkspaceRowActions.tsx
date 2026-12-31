import { useState } from 'react'
import { Ellipsis, LoaderCircle, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { cancelPendingBotThreadOpen } from '@/lib/agent-session/open/bot-thread-open-lifecycle'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { useAgentPaneThreadsDefaultHostId } from '../../activity/threads/use-agent-pane-thread-store-data'
import { useWorkspaceConversationRow } from '../threads/workspace-row-context'
import { startThread } from '../threads/start-thread'
import { useAppStore } from '@/store/index'
import { leaveSettingsThen } from '@/components/settings/page/settings-leave-guard'
import { useWorktreeContextMenuOpenAnchor } from '../workspace-actions/context-menu/worktree-context-menu-open-context'

export function WorkspaceRowActions({
  worktree,
  repo,
  children,
  menuOpen = false
}: {
  worktree: Worktree
  repo: Repo | undefined
  children: React.ReactNode
  menuOpen?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const conversation = useWorkspaceConversationRow()
  const openMenuFromAnchor = useWorktreeContextMenuOpenAnchor()
  const defaultHostId = useAgentPaneThreadsDefaultHostId()
  const hostId = getWorktreeExecutionHostId(worktree, repo, defaultHostId)
  const [busy, setBusy] = useState(false)
  const name = worktree.displayName
  const actionsLabel = t('sidebar.workspaceRow.actions', 'Workspace actions for {{name}}', { name })
  const newThreadLabel = t('sidebar.workspaceRow.newThread', 'New conversation in {{name}}', {
    name
  })

  const launch = async (): Promise<void> => {
    if (busy) {
      return
    }
    let mayStart = false
    await leaveSettingsThen(
      () => useAppStore.getState().activeView === 'settings',
      () => {
        mayStart = true
      }
    )
    if (!mayStart) {
      return
    }
    conversation?.expand()
    setBusy(true)
    cancelPendingBotThreadOpen()
    const intent = watchChatOpenIntent()
    try {
      await startThread({ id: worktree.id, hostId }, intent.moved)
    } catch (error) {
      if (!intent.moved()) {
        toast.error(
          error instanceof Error ? error.message : t('threads.error', 'Could not start thread')
        )
      }
    } finally {
      intent.stop()
      setBusy(false)
    }
  }

  return (
    <div
      data-workspace-row-label=""
      className="group/workspace-row relative flex min-w-0 items-center"
    >
      <div className="min-w-0 flex-1">{children}</div>
      <div
        data-workspace-row-actions=""
        data-workspace-row-actions-open={menuOpen ? '' : undefined}
        className={cn(
          'flex shrink-0 items-center gap-0.5 self-stretch',
          'can-hover:absolute can-hover:end-1 can-hover:top-1/2 can-hover:z-10 can-hover:-translate-y-1/2',
          'can-hover:rounded-md can-hover:bg-worktree-sidebar can-hover:pl-1',
          'can-hover:pointer-events-none can-hover:opacity-0',
          'group-hover/workspace-row:pointer-events-auto group-hover/workspace-row:opacity-100',
          'has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100',
          'has-[button[aria-expanded=true]]:pointer-events-auto has-[button[aria-expanded=true]]:opacity-100',
          menuOpen && 'pointer-events-auto opacity-100'
        )}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation()
          }
        }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-inset"
              size="icon-xs"
              className="size-6 shrink-0"
              data-workspace-row-menu=""
              aria-label={actionsLabel}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              disabled={!openMenuFromAnchor}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                openMenuFromAnchor?.(event.currentTarget)
              }}
            >
              <Ellipsis className="size-3.5" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {actionsLabel}
          </TooltipContent>
        </Tooltip>
        {!isWebClientLocation() && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost-inset"
                size="icon-xs"
                className="size-6 shrink-0"
                data-workspace-row-new-thread=""
                aria-label={newThreadLabel}
                disabled={busy}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  void launch()
                }}
              >
                {busy ? (
                  <LoaderCircle className="size-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Plus className="size-3.5" aria-hidden />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {newThreadLabel}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

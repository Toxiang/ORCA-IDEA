import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useNow } from '@/lib/window-activity/use-now'
import { cn } from '@/lib/class-names'
import { useStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreEntry, useAppStoreFields } from '@/store/use-app-store-keys'
import { useAppStore } from '@/store/index'
import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import { activateWorktreeFromSidebar } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import {
  isTerminalLeafId,
  makePaneKey
} from '../../../../../shared/workspace-layout/stable-pane-id'
import { useActivityThreadActionBindings } from '../../activity/thread-list/use-activity-thread-action-bindings'
import { useAllAgentPaneThreads } from '../../activity/threads/use-agent-pane-threads'
import { useAgentPaneThreadsDefaultHostId } from '../../activity/threads/use-agent-pane-thread-store-data'
import {
  activityThreadRowCopy,
  activityThreadStatusId
} from '../../activity/threads/activity-thread-presentation'
import { useThreadDisplay } from './ThreadDisplayMenu'
import { sidebarThreads } from './sidebar-threads'
import { WorkspaceConversationRowContext } from './workspace-row-context'

const noBotFilter = () => false

export function WorkspaceConversationSection({
  children,
  worktree,
  repo
}: {
  children: React.ReactNode
  worktree: Worktree
  repo: Repo | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const listId = useId()
  const [expanded, setExpanded] = useState(true)
  const defaultHostId = useAgentPaneThreadsDefaultHostId()
  const hostId = getWorktreeExecutionHostId(worktree, repo, defaultHostId)
  const { allThreads, storeData } = useAllAgentPaneThreads({ inbox: true })
  const names = useStructuredChatTabNames()
  const untitled = t('threads.untitled', 'New thread')
  const threads = useMemo(
    () =>
      sidebarThreads({ allThreads, storeData }, names, untitled, noBotFilter).filter(
        (thread) =>
          thread.worktree.id === worktree.id &&
          getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined, defaultHostId) ===
            hostId
      ),
    [allThreads, storeData, names, untitled, worktree.id, defaultHostId, hostId]
  )
  const front = useAppStoreFields(
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    selectFrontTab
  )
  const terminalId = front?.contentType === 'terminal' ? front.entityId : null
  const leaf = useAppStoreEntry(
    'terminalLayoutsByTabId',
    terminalId,
    (layout) => layout?.activeLeafId
  )
  const selectedKey =
    front?.contentType === 'agent-session'
      ? chatPaneKey(front.entityId)
      : terminalId && leaf && isTerminalLeafId(leaf)
        ? makePaneKey(terminalId, leaf)
        : null
  const { selectThread, markThreadRead } = useActivityThreadActionBindings({
    visibleThreads: threads,
    markAllReadThreads: threads,
    acknowledgeAgents: storeData.acknowledgeAgents,
    unacknowledgeAgents: storeData.unacknowledgeAgents
  })
  const locale = useIntlLocale()
  const display = useThreadDisplay()
  const now = useNow(30000, display.timestamp && expanded && threads.length > 0)
  const rowContext = useMemo(
    () => ({
      expanded,
      expand: () => setExpanded(true),
      toggle: () => setExpanded((value) => !value),
      listId
    }),
    [expanded, listId]
  )
  const handleRowClickCapture = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.detail > 1 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    const target = event.target instanceof Element ? event.target : null
    if (
      !target ||
      target.closest(
        '[data-workspace-row-actions], button, a, input, textarea, select, [contenteditable="true"], [data-worktree-title-inline-rename="editing"]'
      )
    ) {
      return
    }
    const state = useAppStore.getState()
    if (state.activeView !== 'terminal') {
      // The card surface forwards to its own activation handler; conversation rows and blank list space return here too.
      if (target.closest('[data-worktree-card-surface]')) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      void activateWorktreeFromSidebar(worktree.id, hostId)
      return
    }
    if (
      target.closest('[data-workspace-conversations-list]') ||
      state.activeWorktreeId !== worktree.id ||
      state.leftSidebarView !== 'project'
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    setExpanded((value) => !value)
  }
  const handleRowKeyDownCapture = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) {
      return
    }
    const target = event.target instanceof Element ? event.target : null
    if (!target?.closest('[data-worktree-title-inline-rename]')) {
      return
    }
    if (
      target.closest(
        '[data-worktree-title-inline-rename="editing"], input, textarea, [contenteditable="true"]'
      )
    ) {
      return
    }
    const state = useAppStore.getState()
    if (
      state.activeView !== 'terminal' ||
      state.activeWorktreeId !== worktree.id ||
      state.leftSidebarView !== 'project'
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    setExpanded((value) => !value)
  }

  return (
    <WorkspaceConversationRowContext.Provider value={rowContext}>
      <div
        data-workspace-conversations=""
        onClickCapture={handleRowClickCapture}
        onKeyDownCapture={handleRowKeyDownCapture}
      >
        <button
          type="button"
          data-workspace-conversations-toggle=""
          aria-label={t('components.workspaceConversationSection.title', 'Conversations')}
          aria-expanded={expanded}
          aria-controls={listId}
          className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:start-1 focus-visible:top-1/2 focus-visible:z-20 focus-visible:-translate-y-1/2 focus-visible:rounded-md focus-visible:bg-worktree-sidebar focus-visible:px-1.5 focus-visible:py-0.5 focus-visible:text-xs focus-visible:shadow-floating focus-visible:ring-1 focus-visible:ring-ring"
          onClick={(event) => {
            event.stopPropagation()
            setExpanded((value) => !value)
          }}
        >
          {t('components.workspaceConversationSection.title', 'Conversations')}
        </button>
        {children}
        <ul
          id={listId}
          hidden={!expanded}
          onPointerDown={(event) => event.stopPropagation()}
          data-workspace-conversations-list=""
          className="@container ms-12 me-1 my-1 min-w-0 space-y-0.5 border-s border-worktree-sidebar-border ps-1"
        >
          {threads.length === 0 && (
            <li className="px-1.5 py-1 text-xs text-muted-foreground">
              {t('components.workspaceConversationSection.empty', 'No conversations yet')}
            </li>
          )}
          {expanded &&
            threads.map((thread) => {
              const selected =
                thread.paneKey === selectedKey ||
                Boolean(terminalId && thread.paneKey === `launch-${terminalId}`)
              const title = thread.paneTitle.trim() || untitled
              const state = activityThreadStatusId(thread)
              const { statusLine } = activityThreadRowCopy(thread, t)
              const showStatus = display.status && state !== 'idle' && state !== 'done'
              const timestamp =
                display.timestamp && thread.latestTimestamp > 0
                  ? formatUiShortTimeAgo(thread.latestTimestamp, locale, now)
                  : ''
              return (
                <li
                  key={thread.paneKey}
                  data-focused-agent-pane={selected || undefined}
                  className={cn(
                    'worktree-agent-row-hover rounded-md',
                    selected && 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
                  )}
                >
                  <Button
                    type="button"
                    variant="ghost-inset"
                    size="inlineInherit"
                    className="w-full min-w-0 justify-start text-start"
                    title={title}
                    aria-label={title}
                    aria-description={[statusLine, timestamp].filter(Boolean).join(' · ')}
                    data-current={selected || undefined}
                    data-workspace-conversation={thread.paneKey}
                    aria-current={selected || undefined}
                    onClick={() => {
                      navigateFromRail(() => {
                        selectThread(thread)
                        if (thread.unread) {
                          markThreadRead(thread)
                        }
                      })
                    }}
                  >
                    <span className="flex w-full min-w-0 items-start gap-2 px-2 py-2">
                      <span
                        className="flex h-5 w-4 shrink-0 items-center justify-center text-muted-foreground"
                        aria-hidden
                      >
                        {showStatus ? (
                          <AgentStateDot state={state} title={null} />
                        ) : thread.unread && !selected ? (
                          <span className="size-2 rounded-full bg-unread" />
                        ) : (
                          <AgentTypeIcon agentType={thread.agentType} size={16} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'line-clamp-2 text-dense leading-5 whitespace-normal wrap-anywhere',
                            selected || thread.unread ? 'font-semibold' : 'font-normal'
                          )}
                          dir="auto"
                        >
                          {title}
                        </span>
                        {statusLine && (
                          <span
                            dir="auto"
                            className="mt-0.5 block truncate text-xs font-normal text-muted-foreground"
                          >
                            {statusLine}
                          </span>
                        )}
                      </span>
                      {timestamp && (
                        <span className="shrink-0 text-2xs leading-5 font-normal text-muted-foreground tabular-nums @max-[180px]:hidden">
                          {timestamp}
                        </span>
                      )}
                    </span>
                  </Button>
                </li>
              )
            })}
        </ul>
      </div>
    </WorkspaceConversationRowContext.Provider>
  )
}

import { useAppStore } from '@/store'
import type { GitHistoryRefs } from '../../../../../shared/git/history/git-history-types'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import {
  normalizeGitGraphHistoryFilters,
  type GitGraphHistoryFilters
} from './git-graph-history-view'
import type { GitGraphHistoryController } from './git-graph-history-controller'

export const gitGraphFilterFor = (worktreeId: string): GitHistoryRefs =>
  useAppStore.getState().gitGraphFiltersByWorktree?.[worktreeId] ?? 'all'

export function gitGraphExecutionHostId(
  file: OpenFile | undefined,
  fallback: ExecutionHostId | null | undefined
): ExecutionHostId | undefined {
  return file?.operationProvenance?.generation.route.executionHostId ?? fallback ?? undefined
}

export function setGitGraphHistoryFilters(
  controller: GitGraphHistoryController,
  next: GitGraphHistoryFilters
): void {
  const normalized = normalizeGitGraphHistoryFilters(next)
  if (JSON.stringify(normalized) === JSON.stringify(controller.view.getState().filters)) {
    return
  }
  controller.actions.cancel()
  controller.scrollOffset = 0
  controller.view.setState({ filters: normalized, revealId: undefined })
  void controller.refresh()
}

import type { GitHistoryItemViewModel } from '../../../../../shared/git/history/git-history-graph'
import type { GitHistoryItem } from '../../../../../shared/git/history/git-history-types'

/** Keep the details panel on a commit from the filtered list when a text/hash query narrows it. */
export function syncGitGraphSelection(
  selected: GitHistoryItem | undefined,
  visibleRows: readonly GitHistoryItemViewModel[],
  select: (id: string) => void,
  cancelPending?: () => void
): void {
  if (!selected) {
    return
  }
  if (visibleRows.some((row) => row.historyItem.id === selected.id)) {
    return
  }
  cancelPending?.()
  const firstVisible = visibleRows[0]?.historyItem.id
  if (firstVisible) {
    select(firstVisible)
  }
}

export function visibleGitGraphSelection(
  selected: GitHistoryItem | undefined,
  visibleRows: readonly GitHistoryItemViewModel[]
): GitHistoryItem | undefined {
  return selected && visibleRows.some((row) => row.historyItem.id === selected.id)
    ? selected
    : undefined
}

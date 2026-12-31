import type { GitHistoryResult } from '../../../../../shared/git/history/git-history-types'

export type GitGraphHistoryFilters = {
  author?: string
  since?: string
  until?: string
  path?: string
}

export function normalizeGitGraphHistoryFilters(
  filters: GitGraphHistoryFilters
): GitGraphHistoryFilters {
  const next: GitGraphHistoryFilters = {}
  const author = filters.author?.trim()
  const since = filters.since?.trim()
  const until = filters.until?.trim()
  const path = filters.path?.trim()
  if (author) {
    next.author = author
  }
  if (since) {
    next.since = since
  }
  if (until) {
    next.until = until
  }
  if (path) {
    next.path = path
  }
  return next
}

export type GitGraphHistoryView = {
  result?: GitHistoryResult
  error?: string
  loading: boolean
  selectedId?: string
  revealId?: string
  filters: GitGraphHistoryFilters
}

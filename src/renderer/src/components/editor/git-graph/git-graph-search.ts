import type {
  GitHistoryItem,
  GitHistoryItemRef
} from '../../../../../shared/git/history/git-history-types'
import {
  includesComposedSearchText,
  toComposedSearchQuery
} from '../../../../../shared/quick-open/quick-open-path-search'

export function matchesGitGraphQuery(item: GitHistoryItem, query: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) {
    return true
  }
  const folded = toComposedSearchQuery(trimmed)
  const hash = item.id.toLowerCase()
  const matches = (value: string | undefined): boolean =>
    value !== undefined && includesComposedSearchText(value.toLowerCase(), folded)
  if (
    hash.startsWith(folded.lower) ||
    matches(item.displayId) ||
    matches(item.subject) ||
    matches(item.message) ||
    matches(item.author) ||
    matches(item.authorEmail)
  ) {
    return true
  }
  return (item.references ?? []).some((ref: GitHistoryItemRef) => matches(ref.name))
}

export type GitGraphDatePreset = 'any' | 'today' | '7d' | '30d' | '90d'

export const GIT_GRAPH_DATE_PRESETS: readonly GitGraphDatePreset[] = [
  'any',
  'today',
  '7d',
  '30d',
  '90d'
]

export function gitGraphDateRange(
  preset: GitGraphDatePreset,
  now = Date.now()
): { since?: string; until?: string } {
  if (preset === 'any') {
    return {}
  }
  if (preset === 'today') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    return { since: start.toISOString() }
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90
  return { since: new Date(now - days * 86_400_000).toISOString() }
}

import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { formatGitHistoryTimestamp } from '@/components/right-sidebar/source-control/sync/git-history-format'

const COMPACT_TIMESTAMP_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
}

export function formatGitGraphCompactDate(timestamp: number | undefined, locale?: string): string {
  if (timestamp == null || !Number.isFinite(timestamp)) {
    return ''
  }
  return uiDateTimeFormat(COMPACT_TIMESTAMP_OPTIONS, locale).format(new Date(timestamp))
}

export function gitGraphTimestampTooltip(timestamp: number | undefined, locale?: string): string {
  return formatGitHistoryTimestamp(timestamp, locale)
}

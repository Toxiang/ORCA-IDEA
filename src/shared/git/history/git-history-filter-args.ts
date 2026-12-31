import type { GitHistoryOptions } from './git-history-types'

export function historyFilterArgs(options: GitHistoryOptions): {
  args: string[]
  path?: string
} {
  const args: string[] = []
  const author = options.author?.trim()
  if (author) {
    if (author.length > 200 || author.includes('\0')) {
      throw new Error('Invalid author filter')
    }
    args.push('--fixed-strings', `--author=${author}`)
  }
  const since = options.since?.trim()
  if (since) {
    if (since.length > 64 || since.includes('\0')) {
      throw new Error('Invalid since date filter')
    }
    args.push(`--since=${since}`)
  }
  const until = options.until?.trim()
  if (until) {
    if (until.length > 64 || until.includes('\0')) {
      throw new Error('Invalid until date filter')
    }
    args.push(`--until=${until}`)
  }
  const pathValue = options.path?.trim().replaceAll('\\', '/')
  if (pathValue && (pathValue.length > 2048 || pathValue.includes('\0'))) {
    throw new Error('Invalid path filter')
  }
  return { args, ...(pathValue ? { path: pathValue } : {}) }
}

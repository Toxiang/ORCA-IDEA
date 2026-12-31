import type { ReactNode } from 'react'
import type { JavaClickNavigationCandidate } from '@/lib/editor/navigation/java-click-navigation-store'
import { buildJavaUsageCodeSegments, type JavaSyntaxTokenKind } from './JavaUsagesSyntax'

const SYNTAX_CLASS: Record<JavaSyntaxTokenKind, string> = {
  keyword: 'text-theme-accent',
  annotation: 'text-callout-note',
  string: 'text-status-success',
  char: 'text-status-success',
  number: 'text-status-warning',
  comment: 'italic text-muted-foreground',
  plain: ''
}

const MATCH_CLASS =
  'rounded-[2px] bg-search-match/45 px-0.5 font-bold text-foreground dark:bg-search-match/25'

function syntaxNode(key: string, kind: JavaSyntaxTokenKind, text: string): ReactNode {
  return (
    <span key={key} data-syntax={kind} className={SYNTAX_CLASS[kind] || undefined}>
      {text}
    </span>
  )
}

export function JavaUsageCode({
  candidate,
  symbolName
}: {
  candidate: JavaClickNavigationCandidate
  symbolName: string
}): React.JSX.Element {
  const previewStatus = candidate.previewStatus ?? 'loaded'
  if (previewStatus === 'pending') {
    return (
      <span
        className="inline-block h-3 w-32 max-w-full animate-pulse rounded bg-muted align-middle motion-reduce:animate-none"
        data-testid="java-navigation-preview-loading"
        aria-hidden
      />
    )
  }
  const symbol = candidate.springLabel ? '' : symbolName
  const { line, segments, matchStart, matchEnd } = buildJavaUsageCodeSegments(candidate, symbol)
  if (!line) {
    const fallback = candidate.signature || symbolName
    return (
      <span
        data-testid="java-navigation-usage-preview"
        className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
      >
        {fallback === symbolName ? (
          <mark
            className={MATCH_CLASS}
            data-testid="java-navigation-match"
            data-match-from={`${candidate.line}:${candidate.column}`}
            data-match-to={`${candidate.endLine}:${candidate.endColumn}`}
          >
            {fallback}
          </mark>
        ) : (
          fallback
        )}
      </span>
    )
  }
  const nodes: ReactNode[] = []
  let index = 0
  let key = 0
  while (index < segments.length) {
    const segment = segments[index]!
    if (segment.match) {
      const matched: ReactNode[] = []
      while (index < segments.length && segments[index]!.match) {
        const piece = segments[index]!
        matched.push(syntaxNode(`${key}-${index}`, piece.kind, piece.text))
        index += 1
      }
      nodes.push(
        <mark
          key={`match-${key}`}
          className={MATCH_CLASS}
          data-testid="java-navigation-match"
          data-match-from={`${candidate.line}:${candidate.column}`}
          data-match-to={`${candidate.endLine}:${candidate.endColumn}`}
        >
          {matched}
        </mark>
      )
      key += 1
      continue
    }
    nodes.push(syntaxNode(`${key}-${index}`, segment.kind, segment.text))
    index += 1
  }
  return (
    <span
      data-testid="java-navigation-usage-preview"
      data-match-start={matchStart}
      data-match-end={matchEnd}
      className="inline-flex min-w-0 max-w-full overflow-hidden font-mono text-xs whitespace-pre text-foreground"
    >
      {nodes}
    </span>
  )
}

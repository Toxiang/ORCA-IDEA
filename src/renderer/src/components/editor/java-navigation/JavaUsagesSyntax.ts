import type { JavaClickNavigationCandidate } from '@/lib/editor/navigation/java-click-navigation-store'

export type JavaSyntaxTokenKind =
  | 'keyword'
  | 'annotation'
  | 'string'
  | 'char'
  | 'number'
  | 'comment'
  | 'plain'

export type JavaSyntaxToken = {
  start: number
  end: number
  kind: JavaSyntaxTokenKind
  text: string
}

const JAVA_KEYWORDS = new Set([
  'abstract',
  'assert',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extends',
  'final',
  'finally',
  'float',
  'for',
  'goto',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'native',
  'new',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'strictfp',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'try',
  'void',
  'volatile',
  'while',
  'var',
  'record',
  'sealed',
  'permits',
  'yield',
  'true',
  'false',
  'null'
])

function pushToken(
  tokens: JavaSyntaxToken[],
  kind: JavaSyntaxTokenKind,
  start: number,
  end: number,
  line: string
): void {
  if (end <= start) {
    return
  }
  const previous = tokens.at(-1)
  if (previous && previous.kind === kind && previous.end === start) {
    previous.end = end
    previous.text = line.slice(previous.start, end)
    return
  }
  tokens.push({ start, end, kind, text: line.slice(start, end) })
}

export function tokenizeJavaLine(line: string): JavaSyntaxToken[] {
  const tokens: JavaSyntaxToken[] = []
  let index = 0
  while (index < line.length) {
    const char = line[index]!
    if (/\s/.test(char)) {
      let end = index + 1
      while (end < line.length && /\s/.test(line[end]!)) {
        end += 1
      }
      pushToken(tokens, 'plain', index, end, line)
      index = end
      continue
    }
    if (char === '/' && line[index + 1] === '/') {
      pushToken(tokens, 'comment', index, line.length, line)
      break
    }
    if (char === '/' && line[index + 1] === '*') {
      const close = line.indexOf('*/', index + 2)
      const end = close === -1 ? line.length : close + 2
      pushToken(tokens, 'comment', index, end, line)
      index = end
      continue
    }
    if (char === '"' || char === "'") {
      let end = index + 1
      while (end < line.length) {
        if (line[end] === '\\') {
          end += 2
          continue
        }
        if (line[end] === char) {
          end += 1
          break
        }
        end += 1
      }
      pushToken(tokens, char === '"' ? 'string' : 'char', index, Math.min(end, line.length), line)
      index = Math.min(end, line.length)
      continue
    }
    if (char === '@' && /[A-Za-z_$]/.test(line[index + 1] ?? '')) {
      let end = index + 2
      while (end < line.length && /[\w$]/.test(line[end]!)) {
        end += 1
      }
      pushToken(tokens, 'annotation', index, end, line)
      index = end
      continue
    }
    if (/[0-9]/.test(char)) {
      let end = index + 1
      while (end < line.length && /[0-9A-Za-z_.]/.test(line[end]!)) {
        end += 1
      }
      if (
        (line[end - 1] === 'e' || line[end - 1] === 'E') &&
        (line[end] === '+' || line[end] === '-')
      ) {
        end += 1
        while (end < line.length && /[0-9]/.test(line[end]!)) {
          end += 1
        }
      }
      pushToken(tokens, 'number', index, end, line)
      index = end
      continue
    }
    if (/[A-Za-z_$]/.test(char)) {
      let end = index + 1
      while (end < line.length && /[\w$]/.test(line[end]!)) {
        end += 1
      }
      const word = line.slice(index, end)
      pushToken(tokens, JAVA_KEYWORDS.has(word) ? 'keyword' : 'plain', index, end, line)
      index = end
      continue
    }
    let end = index + 1
    while (
      end < line.length &&
      !/[\sA-Za-z0-9_$"'@]/.test(line[end]!) &&
      !(line[end] === '/' && (line[end + 1] === '/' || line[end + 1] === '*'))
    ) {
      end += 1
    }
    pushToken(tokens, 'plain', index, end, line)
    index = end
  }
  return tokens
}

export type JavaUsageCodeSegment = JavaSyntaxToken & { match: boolean }

export function usageMatchRange(
  candidate: JavaClickNavigationCandidate,
  symbolName: string
): { line: string; start: number; end: number } {
  const raw = candidate.lineText ?? ''
  const trimmedStart = raw.trimStart()
  const leading = raw.length - trimmedStart.length
  const line = trimmedStart.trimEnd().replace(/\r$/, '')
  if (!line) {
    return { line: '', start: 0, end: 0 }
  }
  const start = Math.min(line.length, Math.max(0, candidate.column - 1 - leading))
  let end = candidate.line === candidate.endLine ? candidate.endColumn - 1 - leading : line.length
  end = Math.max(start, Math.min(line.length, end))
  if (end === start && symbolName) {
    const found = line.indexOf(symbolName, Math.max(0, start - 1))
    if (found !== -1) {
      return { line, start: found, end: found + symbolName.length }
    }
  }
  return { line, start, end }
}

export function buildJavaUsageCodeSegments(
  candidate: JavaClickNavigationCandidate,
  symbolName: string
): { line: string; segments: JavaUsageCodeSegment[]; matchStart: number; matchEnd: number } {
  const range = usageMatchRange(candidate, symbolName)
  if (!range.line) {
    return { line: '', segments: [], matchStart: 0, matchEnd: 0 }
  }
  const segments: JavaUsageCodeSegment[] = []
  for (const token of tokenizeJavaLine(range.line)) {
    const cuts = [token.start]
    if (range.start > token.start && range.start < token.end) {
      cuts.push(range.start)
    }
    if (range.end > token.start && range.end < token.end) {
      cuts.push(range.end)
    }
    cuts.push(token.end)
    for (let i = 0; i < cuts.length - 1; i += 1) {
      const start = cuts[i]!
      const end = cuts[i + 1]!
      if (end <= start) {
        continue
      }
      segments.push({
        start,
        end,
        kind: token.kind,
        text: range.line.slice(start, end),
        match: start >= range.start && end <= range.end && range.end > range.start
      })
    }
  }
  return { line: range.line, segments, matchStart: range.start, matchEnd: range.end }
}

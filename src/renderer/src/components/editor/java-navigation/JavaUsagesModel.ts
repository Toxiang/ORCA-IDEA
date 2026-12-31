import type {
  JavaClickNavigationCandidate,
  JavaClickNavigationMenu
} from '@/lib/editor/navigation/java-click-navigation-store'
import { areSameFilePaths } from '@/lib/editor/navigation/same-file-paths'

export type JavaUsagesScope = 'all' | 'current' | 'production' | 'test'
export type JavaUsageAccess = 'read' | 'write'
export type JavaUsageKind = NonNullable<JavaClickNavigationMenu['declaration']>['kind']

export const JAVA_USAGES_SCOPES: readonly JavaUsagesScope[] = [
  'all',
  'current',
  'production',
  'test'
]

export type JavaUsagesFilterState = {
  scope: JavaUsagesScope
  showRead: boolean
  showWrite: boolean
  query: string
}

export type JavaUsagesFilteredCandidate = {
  candidate: JavaClickNavigationCandidate
  index: number
  access: JavaUsageAccess
  test: boolean
}

const TEST_SEGMENT = /(?:^|\/)(?:test|tests|it)(?:\/|$)/i
const TEST_SRC = /(?:^|\/)src\/(?:test|it)(?:\/|$)/i
const TEST_FILE = /(?:Test|Tests|IT)\.java$/

export function isJavaTestPath(relativePath: string): boolean {
  const path = relativePath.replaceAll('\\', '/')
  return TEST_SEGMENT.test(path) || TEST_SRC.test(path) || TEST_FILE.test(path)
}

export function classifyJavaUsageAccess(candidate: JavaClickNavigationCandidate): JavaUsageAccess {
  const line = (candidate.lineText ?? '').replace(/\r$/, '')
  if (!line.trim()) {
    return 'read'
  }
  const start = Math.max(0, Math.min(line.length, candidate.column - 1))
  let end = Math.max(
    start,
    Math.min(
      line.length,
      candidate.line === candidate.endLine ? candidate.endColumn - 1 : line.length
    )
  )
  if (end === start && candidate.symbolName) {
    const found = line.indexOf(candidate.symbolName, Math.max(0, start - 1))
    if (found !== -1) {
      end = found + candidate.symbolName.length
    }
  }
  const after = line.slice(end)
  const before = line.slice(0, start)
  const writeAfter = after.replace(/^\s*(?:\[[^\]]*\]\s*)+/, '')
  if (/^\s*(?:\+\+|--|(?:<<|>>|>>>|[+\-*/%&|^])?=(?!=))/.test(writeAfter)) {
    return 'write'
  }
  if (/(?:\+\+|--)\s*$/.test(before)) {
    return 'write'
  }
  return 'read'
}

export function availableJavaUsagesScopes(originPath?: string | null): JavaUsagesScope[] {
  const hasOrigin = Boolean(originPath?.trim())
  return JAVA_USAGES_SCOPES.filter((scope) => hasOrigin || scope !== 'current')
}

export function nextJavaUsagesScope(
  current: JavaUsagesScope,
  originPath?: string | null
): JavaUsagesScope {
  const scopes = availableJavaUsagesScopes(originPath)
  const index = scopes.indexOf(current)
  return scopes[(index + 1) % scopes.length] ?? 'all'
}

export function filterJavaUsages(input: {
  candidates: readonly JavaClickNavigationCandidate[]
  originPath?: string | null
  worktreePath?: string | null
  scope: JavaUsagesScope
  showRead: boolean
  showWrite: boolean
  query: string
}): JavaUsagesFilteredCandidate[] {
  const origin = input.originPath?.trim() || null
  const terms = input.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const result: JavaUsagesFilteredCandidate[] = []
  input.candidates.forEach((candidate, index) => {
    const access = classifyJavaUsageAccess(candidate)
    if (access === 'read' ? !input.showRead : !input.showWrite) {
      return
    }
    const test = isJavaTestPath(candidate.relativePath)
    if (input.scope === 'current') {
      if (
        !origin ||
        !areSameFilePaths(candidate.relativePath, origin, input.worktreePath ?? undefined)
      ) {
        return
      }
    } else if (input.scope === 'production' && test) {
      return
    } else if (input.scope === 'test' && !test) {
      return
    }
    if (terms.length > 0) {
      const haystack = [
        candidate.relativePath,
        candidate.lineText,
        candidate.signature,
        candidate.symbolName,
        String(candidate.line)
      ]
        .join('\n')
        .toLowerCase()
      if (!terms.every((term) => haystack.includes(term))) {
        return
      }
    }
    result.push({ candidate, index, access, test })
  })
  return result
}

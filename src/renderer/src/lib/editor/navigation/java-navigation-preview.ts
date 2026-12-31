/**
 * Adapted from OpenIDEA (commit 03407d3e0188576df77c5b1713239637aec97a4a):
 * - src/editor/core/model/tabTitles.ts `disambiguateTitles` for same-name directory hints.
 * - src/features/code-insight/UsagesView.tsx `UsagePreview` and usages.ts `trimPreview` for
 *   range-segmented code previews.
 * Modifications: workspace-aware path comparison through Orca's same-file helpers instead of
 * Windows path assumptions; keeps true target range coordinates and only ellipsizes the
 * leading preview context for Orca's compact panel; no CodeMirror or OpenIDEA UI framework.
 */
import type { JavaClickNavigationCandidate } from './java-click-navigation-store'
import {
  areSameFilePaths,
  sameFilePathLookupKey,
  splitSameFilePathSegments
} from './same-file-paths'

export type JavaNavigationPreview = {
  prefix: string
  match: string
  suffix: string
  fullText: string
}

const MAX_PREVIEW_BEFORE = 20

export function splitJavaNavigationPath(
  relativePath: string,
  worktreePath?: string
): {
  directory: string
  fileName: string
} {
  const segments = splitSameFilePathSegments(relativePath, worktreePath)
  if (segments.length === 0) {
    return { directory: '', fileName: relativePath }
  }
  const fileName = segments.at(-1) ?? relativePath
  return {
    directory: segments.length > 1 ? `${segments.slice(0, -1).join('/')}/` : '',
    fileName
  }
}

export function disambiguateJavaNavigationTitles(
  paths: readonly string[],
  options?: { worktreePath?: string | null; titleOf?: (path: string) => string }
): Map<string, string> {
  const worktreePath = options?.worktreePath ?? undefined
  const titleOf =
    options?.titleOf ?? ((path: string) => splitJavaNavigationPath(path, worktreePath).fileName)
  type UniqueFile = {
    canonical: string
    aliases: string[]
    parents: string[]
  }
  const unique: UniqueFile[] = []
  const byLookupKey = new Map<string, UniqueFile[]>()
  for (const path of paths) {
    const key = sameFilePathLookupKey(path, worktreePath)
    const bucket = byLookupKey.get(key)
    const existing = bucket?.find((entry) => areSameFilePaths(entry.canonical, path, worktreePath))
    if (existing) {
      existing.aliases.push(path)
      continue
    }
    const segments = splitSameFilePathSegments(path, worktreePath)
    const entry: UniqueFile = {
      canonical: path,
      aliases: [path],
      parents: segments.slice(0, -1).toReversed()
    }
    unique.push(entry)
    if (bucket) {
      bucket.push(entry)
    } else {
      byLookupKey.set(key, [entry])
    }
  }

  const groups = new Map<string, UniqueFile[]>()
  for (const entry of unique) {
    const title = titleOf(entry.canonical)
    const group = groups.get(title)
    if (group) {
      group.push(entry)
    } else {
      groups.set(title, [entry])
    }
  }

  const labels = new Map<string, string>()
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue
    }
    const directories = group.map((entry) => entry.parents)
    const nameCounts = new Map<string, number>()
    const suffixCounts = new Map<string, number>()
    const suffixes = directories.map((names) => {
      for (const name of new Set(names)) {
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
      }
      let suffix = ''
      return names.map((name) => {
        suffix = suffix ? `${name}/${suffix}` : name
        suffixCounts.set(suffix, (suffixCounts.get(suffix) ?? 0) + 1)
        return suffix
      })
    })
    group.forEach((entry, index) => {
      const names = directories[index]!
      const pathSuffixes = suffixes[index]!
      const uniqueParent = names.find((segment) => nameCounts.get(segment) === 1)
      const hint =
        uniqueParent ??
        pathSuffixes.find((suffix, depth) => depth > 0 && suffixCounts.get(suffix) === 1)
      const parent = pathSuffixes.at(-1) ?? '/'
      const sameParent = suffixCounts.get(parent) !== 1
      const resolved =
        hint ??
        (sameParent
          ? `${parent}/${splitJavaNavigationPath(entry.canonical, worktreePath).fileName}`
          : parent)
      for (const alias of entry.aliases) {
        labels.set(alias, resolved)
      }
    })
  }
  return labels
}

export function buildJavaNavigationAmbiguousDirectories(
  candidates: readonly Pick<JavaClickNavigationCandidate, 'relativePath'>[],
  worktreePath?: string | null
): Map<string, string> {
  return disambiguateJavaNavigationTitles(
    candidates.map((candidate) => candidate.relativePath),
    { worktreePath }
  )
}

function trimBeforePrefix(before: string): string {
  if (before.length <= MAX_PREVIEW_BEFORE) {
    return before
  }
  const searchStart = before.length - MAX_PREVIEW_BEFORE
  const nextSpace = before.indexOf(' ', searchStart)
  const cut = nextSpace !== -1 && nextSpace < before.length - 1 ? nextSpace + 1 : searchStart
  return `…${before.slice(cut)}`
}

export function buildJavaNavigationPreview(
  lineText: string,
  target: Pick<
    JavaClickNavigationCandidate,
    'column' | 'endColumn' | 'endLine' | 'line' | 'symbolName'
  >,
  symbolName = target.symbolName
): JavaNavigationPreview {
  const raw = lineText || ''
  if (!raw.trim()) {
    return { prefix: '', match: symbolName, suffix: '', fullText: symbolName }
  }
  const trimmedStart = raw.trimStart()
  const leading = raw.length - trimmedStart.length
  const line = trimmedStart.trimEnd().replace(/\r$/, '')
  if (!line) {
    return { prefix: '', match: symbolName, suffix: '', fullText: symbolName }
  }
  let start = Math.min(line.length, Math.max(0, target.column - 1 - leading))
  let end = target.line === target.endLine ? target.endColumn - 1 - leading : line.length
  end = Math.min(line.length, Math.max(start, end))
  if (end === start && symbolName) {
    const found = line.indexOf(symbolName, Math.max(0, start - 1))
    if (found !== -1) {
      start = found
      end = found + symbolName.length
    }
  }
  const match = line.slice(start, end)
  return {
    prefix: trimBeforePrefix(line.slice(0, start)),
    match: match || symbolName,
    suffix: line.slice(end),
    fullText: line
  }
}

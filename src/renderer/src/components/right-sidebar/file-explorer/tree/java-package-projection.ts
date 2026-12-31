// Adapted from OpenIDEA src/features/project-tree/model.ts, ProjectView.tsx and store.ts
// (commit 03407d3e0188576df77c5b1713239637aec97a4a; Apache-2.0, resources/licenses/openidea).
// Orca keeps real tail paths, supports Unicode package names and module-aware source roots,
// and loads single-child package chains lazily without treating unloaded directories as empty.
import { getRelativePathInsideRoot } from '@/lib/path'
import type { DirCache, TreeNode } from './file-explorer-types'

const JAVA_SOURCE_ANCESTOR_SUFFIX_SEGMENTS = [['src'], ['src', 'main'], ['src', 'test']] as const
export const MAX_JAVA_PACKAGE_CHAIN = 64

function normalizedRelativePath(relativePath: string): string {
  return relativePath.replaceAll('\\', '/').replace(/^\/+|\/+$/g, '')
}

function pathSegments(relativePath: string): string[] {
  const normalized = normalizedRelativePath(relativePath)
  return normalized ? normalized.split('/') : []
}

function endsWithSegments(segments: readonly string[], suffix: readonly string[]): boolean {
  if (segments.length < suffix.length) {
    return false
  }
  const offset = segments.length - suffix.length
  return suffix.every((segment, index) => segments[offset + index] === segment)
}

export function javaSourceRootForPath(relativePath: string): string | null {
  const segments = pathSegments(relativePath)
  for (let index = 0; index <= segments.length - 3; index += 1) {
    if (
      segments[index] === 'src' &&
      (segments[index + 1] === 'main' || segments[index + 1] === 'test') &&
      segments[index + 2] === 'java'
    ) {
      return segments.slice(0, index + 3).join('/')
    }
  }
  return null
}

export function isJavaSourceRootPath(relativePath: string): boolean {
  const normalized = normalizedRelativePath(relativePath)
  return javaSourceRootForPath(normalized) === normalized
}

export function isJavaSourceRootAncestor(relativePath: string): boolean {
  const segments = pathSegments(relativePath)
  return JAVA_SOURCE_ANCESTOR_SUFFIX_SEGMENTS.some((suffix) => endsWithSegments(segments, suffix))
}

export function isJavaPackageDirectoryName(name: string): boolean {
  return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name)
}

function isJavaPackageDirectoryCandidate(row: TreeNode, editingPath?: string): boolean {
  return (
    row.isDirectory &&
    !row.isSymlink &&
    row.path !== editingPath &&
    isJavaPackageDirectoryName(row.name)
  )
}

function visibleExplorerChildren({
  parentPath,
  dirCache,
  shouldHideRow
}: {
  parentPath: string
  dirCache: Record<string, DirCache>
  shouldHideRow: (row: TreeNode) => boolean
}): TreeNode[] | null {
  const listing = dirCache[parentPath]
  if (!listing || listing.more || listing.error) {
    return null
  }
  return listing.children.filter((child) => !shouldHideRow(child))
}

export function nextJavaPackageChild({
  parentPath,
  dirCache,
  editingPath,
  shouldHideRow
}: {
  parentPath: string
  dirCache: Record<string, DirCache>
  editingPath?: string
  shouldHideRow: (row: TreeNode) => boolean
}): TreeNode | null {
  const visibleChildren = visibleExplorerChildren({ parentPath, dirCache, shouldHideRow })
  if (!visibleChildren || visibleChildren.length !== 1) {
    return null
  }
  const only = visibleChildren[0]
  return isJavaPackageDirectoryCandidate(only, editingPath) ? only : null
}

function visibleJavaPackageChildDirectories({
  parentPath,
  dirCache,
  editingPath,
  shouldHideRow
}: {
  parentPath: string
  dirCache: Record<string, DirCache>
  editingPath?: string
  shouldHideRow: (row: TreeNode) => boolean
}): TreeNode[] {
  const visibleChildren = visibleExplorerChildren({ parentPath, dirCache, shouldHideRow })
  return visibleChildren
    ? visibleChildren.filter((child) => isJavaPackageDirectoryCandidate(child, editingPath))
    : []
}

/** OpenIDEA makeNode: merge single-child directories, stopping at branches, files, links or source boundaries. */
export function collectJavaPackageSegments({
  row,
  dirCache,
  editingPath,
  shouldHideRow
}: {
  row: TreeNode
  dirCache: Record<string, DirCache>
  editingPath?: string
  shouldHideRow: (row: TreeNode) => boolean
}): {
  tail: TreeNode
  segments?: TreeNode[]
  packageCandidate: boolean
  sourceRootRow: boolean
} {
  const normalizedRelative = normalizedRelativePath(row.relativePath)
  const sourceRoot = javaSourceRootForPath(normalizedRelative)
  const sourceRootRow = sourceRoot === normalizedRelative
  const packageCandidate =
    sourceRoot !== null && !sourceRootRow && isJavaPackageDirectoryCandidate(row, editingPath)
  let tail = row
  let segments: TreeNode[] | undefined
  if (packageCandidate) {
    while (!tail.isSymlink && tail.path !== editingPath) {
      const only = nextJavaPackageChild({
        parentPath: tail.path,
        dirCache,
        editingPath,
        shouldHideRow
      })
      if (!only) {
        break
      }
      segments ??= [row]
      segments.push(only)
      tail = only
      if (segments.length >= MAX_JAVA_PACKAGE_CHAIN) {
        break
      }
    }
  }
  return { tail, segments, packageCandidate, sourceRootRow }
}

/** Keeps module/source-root levels separate when ordinary Compact Folders is enabled. */
export function chainReachesJavaSourceRoot({
  row,
  dirCache,
  shouldHideRow
}: {
  row: TreeNode
  dirCache: Record<string, DirCache>
  shouldHideRow: (row: TreeNode) => boolean
}): boolean {
  let current = row
  for (let depth = 0; depth < MAX_JAVA_PACKAGE_CHAIN; depth += 1) {
    if (
      isJavaSourceRootPath(current.relativePath) ||
      isJavaSourceRootAncestor(current.relativePath)
    ) {
      return true
    }
    const visibleChildren = visibleExplorerChildren({
      parentPath: current.path,
      dirCache,
      shouldHideRow
    })
    if (!visibleChildren || visibleChildren.length !== 1) {
      return false
    }
    const only = visibleChildren[0]
    if (!only.isDirectory || only.isSymlink) {
      return false
    }
    current = only
  }
  return false
}

/** One bounded look-or-read-ahead per single-child package chain, matching OpenIDEA store.ts:1443. */
export function javaPackageChainLoadTargets({
  dirCache,
  expanded,
  loadingDirPaths,
  worktreePath,
  shouldHideRow = () => false,
  editingPath
}: {
  dirCache: Record<string, DirCache>
  expanded: ReadonlySet<string>
  loadingDirPaths: ReadonlySet<string>
  worktreePath: string | null
  shouldHideRow?: (row: TreeNode) => boolean
  editingPath?: string
}): string[] {
  if (!worktreePath) {
    return []
  }
  const targets = new Set<string>()
  for (const startPath of expanded) {
    const relative = getRelativePathInsideRoot(startPath, worktreePath)
    if (relative === null || javaSourceRootForPath(relative) === null) {
      continue
    }
    const packageRoots = visibleJavaPackageChildDirectories({
      parentPath: startPath,
      dirCache,
      editingPath,
      shouldHideRow
    })
    for (const packageRoot of packageRoots) {
      let current = packageRoot
      for (let depth = 0; depth < MAX_JAVA_PACKAGE_CHAIN; depth += 1) {
        if (loadingDirPaths.has(current.path)) {
          break
        }
        const listing = dirCache[current.path]
        if (!listing) {
          targets.add(current.path)
          break
        }
        if (listing.more || listing.error) {
          break
        }
        const only = nextJavaPackageChild({
          parentPath: current.path,
          dirCache,
          editingPath,
          shouldHideRow
        })
        if (!only) {
          break
        }
        if (loadingDirPaths.has(only.path)) {
          break
        }
        const childListing = dirCache[only.path]
        if (!childListing) {
          targets.add(only.path)
          break
        }
        if (childListing.more || childListing.error) {
          break
        }
        current = only
      }
    }
  }
  return [...targets]
}

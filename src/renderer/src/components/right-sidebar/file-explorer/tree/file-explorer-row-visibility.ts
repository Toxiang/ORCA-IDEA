import { isPathIgnored } from '../../../../../../shared/git/status/git-path-decoration'
import type { DirCache, TreeNode } from './file-explorer-types'
import { isExplorerPathHidden } from './file-explorer-entries'

export type VisibleFileExplorerRowProjectionInput = {
  dirCache: Record<string, DirCache>
  expanded: Set<string>
  worktreePath: string | null
  displayRootPath?: string | null
}

/** Collects worktree-relative paths beneath the displayed root, respecting expanded folders and dotfile visibility. */
export function getFileExplorerIgnoredQueryRelativePaths(
  input: VisibleFileExplorerRowProjectionInput,
  showDotfiles: boolean,
  showJavaMetadata?: boolean
): string[] {
  const { dirCache, expanded, worktreePath, displayRootPath = worktreePath } = input
  if (!worktreePath) {
    return []
  }

  const relativePaths: string[] = []
  const visitChildren = (parentPath: string): void => {
    const cached = dirCache[parentPath]
    if (!cached?.children) {
      return
    }
    for (const row of cached.children) {
      if (isExplorerPathHidden(row.relativePath, worktreePath, showDotfiles, showJavaMetadata)) {
        continue
      }
      relativePaths.push(row.relativePath)
      if (row.isDirectory && expanded.has(row.path)) {
        visitChildren(row.path)
      }
    }
  }
  if (displayRootPath) {
    visitChildren(displayRootPath)
  }
  return relativePaths
}

export function createFileExplorerRowVisibilityFilter({
  worktreePath,
  showDotfiles,
  showJavaMetadata,
  showGitIgnoredFiles,
  ignoredSet
}: {
  worktreePath: string | null | undefined
  showDotfiles: boolean
  showJavaMetadata?: boolean
  showGitIgnoredFiles: boolean
  ignoredSet: Set<string>
}): (row: TreeNode) => boolean {
  return (row) => {
    if (isExplorerPathHidden(row.relativePath, worktreePath, showDotfiles, showJavaMetadata)) {
      return true
    }
    return !showGitIgnoredFiles && isPathIgnored(ignoredSet, row.relativePath)
  }
}

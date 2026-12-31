// Row-chain projection adapted from OpenIDEA src/features/project-tree/model.ts
// (Apache-2.0; see resources/licenses/openidea); Orca keeps its virtual list and real paths.
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useJavaExplorerOptions } from './use-java-explorer-options'
import type { DirCache, TreeNode } from './file-explorer-types'
import {
  createFileExplorerRowProjectionFromParts,
  type VisibleExplorerRow,
  type FileExplorerRowProjection
} from './file-explorer-row-projection'
import { buildIgnoredSet } from '../../../../../../shared/git/status/git-path-decoration'
import { useFileExplorerIgnoredPaths } from './use-file-explorer-ignored-paths'
import { appStoreActions } from '@/store/actions'
import {
  createFileExplorerRowVisibilityFilter,
  getFileExplorerIgnoredQueryRelativePaths,
  type VisibleFileExplorerRowProjectionInput
} from './file-explorer-row-visibility'
import { chainReachesJavaSourceRoot, collectJavaPackageSegments } from './java-package-projection'

const EMPTY_RELATIVE_PATHS: string[] = []
const MAX_COMPACT_FOLDERS = 3
const MAX_COMPACT_NAME_LENGTH = 18

type VisibleFileExplorerRowProjectionOptions = {
  compactFolders: boolean
  editingPath?: string
  ignoredSet: Set<string>
  showDotfiles: boolean
  showJavaMetadata?: boolean
  showGitIgnoredFiles: boolean
}

export { getFileExplorerIgnoredQueryRelativePaths }

/** Projects the displayed subtree without rebasing row paths, including when filename filtering synthesizes nodes. */
export function createVisibleFileExplorerRowProjection(
  input: VisibleFileExplorerRowProjectionInput,
  options: VisibleFileExplorerRowProjectionOptions
): FileExplorerRowProjection {
  const { dirCache, expanded, worktreePath, displayRootPath = worktreePath } = input
  const visibleFlatRows: VisibleExplorerRow[] = []
  const compactedLevels = new Map<string, number>()
  const rowsByPath = new Map<string, TreeNode>()
  const processedPaths = new Set<string>()
  if (!worktreePath) {
    return createFileExplorerRowProjectionFromParts(visibleFlatRows, rowsByPath)
  }
  const shouldHideRow = createFileExplorerRowVisibilityFilter({
    worktreePath,
    showDotfiles: options.showDotfiles,
    showJavaMetadata: options.showJavaMetadata,
    showGitIgnoredFiles: options.showGitIgnoredFiles,
    ignoredSet: options.ignoredSet
  })

  const visitChildren = (parentPath: string, levels: number): void => {
    const cached = dirCache[parentPath]
    if (!cached?.children) {
      return
    }
    const visitRow = (row: TreeNode): void => {
      if (processedPaths.has(row.path)) {
        return
      }
      processedPaths.add(row.path)
      if (shouldHideRow(row)) {
        return
      }
      rowsByPath.set(row.path, row)
      if (!row.isDirectory) {
        visibleFlatRows.push(row)
        return
      }

      let tail = row
      let nameLength = row.name.length
      const {
        tail: packageTail,
        segments: javaSegments,
        packageCandidate,
        sourceRootRow
      } = collectJavaPackageSegments({
        row,
        dirCache,
        editingPath: options.editingPath,
        shouldHideRow
      })
      let segments = javaSegments
      tail = packageTail
      for (const segment of segments ?? []) {
        rowsByPath.set(segment.path, segment)
      }
      const canCompactOrdinary =
        options.compactFolders &&
        !packageCandidate &&
        !sourceRootRow &&
        !chainReachesJavaSourceRoot({ row, dirCache, shouldHideRow })
      // Bound both the number of targets in a narrow row and work per virtual item.
      while (
        canCompactOrdinary &&
        expanded.has(tail.path) &&
        !tail.isSymlink &&
        tail.path !== options.editingPath &&
        (segments?.length ?? 1) < MAX_COMPACT_FOLDERS
      ) {
        const listing = dirCache[tail.path]
        if (!listing || listing.more || listing.error || listing.children.length !== 1) {
          break
        }
        const child = listing.children[0]
        if (
          !child.isDirectory ||
          child.isSymlink ||
          nameLength + child.name.length > MAX_COMPACT_NAME_LENGTH ||
          child.path === options.editingPath ||
          shouldHideRow(child)
        ) {
          break
        }
        nameLength += child.name.length
        segments ??= [row]
        segments.push(child)
        rowsByPath.set(child.path, child)
        tail = child
      }

      const hidden = levels + (segments ? segments.length - 1 : 0)
      if (hidden) {
        compactedLevels.set(tail.path, hidden)
      }
      let visibleRow: TreeNode
      if (segments) {
        visibleRow = {
          ...tail,
          ...(packageCandidate
            ? {
                name: segments.map((segment) => segment.name).join('.'),
                isJavaPackage: true as const
              }
            : {}),
          segments
        }
      } else if (packageCandidate) {
        visibleRow = { ...row, isJavaPackage: true as const }
      } else if (sourceRootRow) {
        visibleRow = { ...row, isJavaSourceRoot: true as const }
      } else {
        visibleRow = tail
      }
      visibleFlatRows.push(visibleRow)
      if (expanded.has(tail.path)) {
        visitChildren(tail.path, hidden)
      }
    }
    for (const row of cached.children) {
      visitRow(row)
    }
  }
  if (displayRootPath) {
    visitChildren(displayRootPath, 0)
  }

  return createFileExplorerRowProjectionFromParts(
    visibleFlatRows,
    rowsByPath,
    compactedLevels,
    shouldHideRow
  )
}

function relativePathListsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

/** Retain equal path-list identity across dirCache wave commits to avoid repeated uncancellable whole-tree ignore queries. */
function useContentStableRelativePaths(relativePaths: string[]): string[] {
  const prevRef = useRef<string[] | null>(null)
  const prev = prevRef.current
  // Publish the returned stable identity; publishing input leaves a one-commit lag that recreates wave churn.
  const stable = prev && relativePathListsEqual(prev, relativePaths) ? prev : relativePaths
  // Publish after commit to keep render pure; new lists may lose stability, never freshness.
  useEffect(() => {
    prevRef.current = stable
  }, [stable])
  return stable
}

/** Combines scoped rows with host-aware ignore checks while retaining worktree-relative Git query paths. */
export function useFileExplorerVisibleRowProjection(
  activeWorktreeId: string | null,
  worktreePath: string | null,
  dirCache: Record<string, DirCache>,
  expanded: Set<string>,
  activeRepoSupportsGit: boolean,
  showDotfiles: boolean,
  displayRootPath: string | null = worktreePath,
  compactFolders = true,
  editingPath?: string
): {
  rowProjection: FileExplorerRowProjection
  ignoredByRelativePath: Set<string>
  showGitIgnoredFiles: boolean
  toggleGitIgnoredFiles: () => void
} {
  const showGitIgnoredFiles = useAppStoreKey(
    'settings',
    (settings) => settings?.showGitIgnoredFiles ?? true
  )
  const updateSettings = appStoreActions.updateSettings
  const { showJavaMetadata } = useJavaExplorerOptions(activeWorktreeId)
  const rebuiltRelativePaths = useMemo(
    () =>
      activeRepoSupportsGit
        ? getFileExplorerIgnoredQueryRelativePaths(
            { dirCache, expanded, worktreePath, displayRootPath },
            showDotfiles,
            showJavaMetadata
          )
        : EMPTY_RELATIVE_PATHS,
    [
      activeRepoSupportsGit,
      dirCache,
      expanded,
      showDotfiles,
      showJavaMetadata,
      worktreePath,
      displayRootPath
    ]
  )
  const relativePaths = useContentStableRelativePaths(rebuiltRelativePaths)
  const canLoadIgnoredPaths =
    activeRepoSupportsGit &&
    Boolean(activeWorktreeId) &&
    Boolean(worktreePath) &&
    relativePaths.length > 0
  const effectiveIgnoredPaths = useFileExplorerIgnoredPaths({
    activeWorktreeId,
    canLoadIgnoredPaths,
    relativePaths,
    shouldDebounceIgnoredQuery: false,
    worktreePath
  })
  const ignoredSet = useMemo(
    () => buildIgnoredSet(effectiveIgnoredPaths, worktreePath),
    [effectiveIgnoredPaths, worktreePath]
  )
  const rowProjection = useMemo(
    () =>
      createVisibleFileExplorerRowProjection(
        { dirCache, expanded, worktreePath, displayRootPath },
        {
          compactFolders,
          editingPath,
          ignoredSet,
          showDotfiles,
          showJavaMetadata,
          showGitIgnoredFiles
        }
      ),
    [
      dirCache,
      expanded,
      ignoredSet,
      compactFolders,
      editingPath,
      showDotfiles,
      showJavaMetadata,
      showGitIgnoredFiles,
      worktreePath,
      displayRootPath
    ]
  )
  const ignoredByRelativePath = useMemo(
    () => (showGitIgnoredFiles ? ignoredSet : new Set<string>()),
    [ignoredSet, showGitIgnoredFiles]
  )
  const toggleGitIgnoredFiles = useCallback(() => {
    void updateSettings({ showGitIgnoredFiles: !showGitIgnoredFiles })
  }, [showGitIgnoredFiles, updateSettings])

  return {
    rowProjection,
    ignoredByRelativePath,
    showGitIgnoredFiles,
    toggleGitIgnoredFiles
  }
}

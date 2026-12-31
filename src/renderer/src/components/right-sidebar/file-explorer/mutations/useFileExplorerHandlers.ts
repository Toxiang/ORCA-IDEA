import { fileExplorerOwnerReadOnly } from '../tree/file-explorer-types'
import { useCallback } from 'react'
import { detectLanguage } from '../../../../../../shared/editor-language/editor-language-detect'
import { toast } from 'sonner'
import type { TreeNode } from '../tree/file-explorer-types'
import { translate } from '@/i18n/i18n'
import {
  getFileExplorerOwnerUnresolvedMessage,
  requireMatchingFileExplorerOperationRoute
} from '../navigation/file-explorer-operation-owner'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { fileExplorerNodeTabRelativePath } from '../tree/file-explorer-directory-listing'

type UseFileExplorerHandlersParams = {
  activeWorktreeId: string | null
  expanded?: ReadonlySet<string>
  runtimeEnvironmentId?: string | null
  openFile: (
    params: {
      filePath: string
      relativePath: string
      worktreeId: string
      language: string
      mode: 'edit'
      runtimeEnvironmentId?: string | null
      readOnly?: boolean
    },
    options?: {
      preview?: boolean
      suppressActiveRuntimeFallback?: boolean
      focusEditor?: boolean
    }
  ) => string | Promise<string | undefined>
  toggleDir: (worktreeId: string, dirPath: string) => void
  canToggleDirectories?: boolean
  loadDir: (
    dirPath: string,
    depth: number,
    options?: { force?: boolean; failOnError?: boolean; wakeWslDistro?: boolean }
  ) => Promise<boolean>
  statPath: (path: string) => Promise<{ isDirectory: boolean; escapesWorktree?: boolean }>
  markPathAsDirectory: (path: string) => void
  setSelectedPath: (path: string) => void
}

type UseFileExplorerHandlersReturn = {
  handleClick: (node: TreeNode) => void
  handleDoubleClick: (node: TreeNode) => void
}

export async function activateFileExplorerNode(args: {
  node: TreeNode
  activeWorktreeId: string | null
  runtimeEnvironmentId?: string | null
  openFile: UseFileExplorerHandlersParams['openFile']
  toggleDir: (worktreeId: string, dirPath: string) => void
  canToggleDirectories?: boolean
  loadDir: UseFileExplorerHandlersParams['loadDir']
  statPath: UseFileExplorerHandlersParams['statPath']
  markPathAsDirectory: (path: string) => void
  setSelectedPath: (path: string) => void
  expanded?: ReadonlySet<string>
  preview?: boolean
}): Promise<void> {
  const {
    node,
    activeWorktreeId,
    openFile,
    toggleDir,
    canToggleDirectories = true,
    loadDir,
    statPath,
    markPathAsDirectory,
    setSelectedPath,
    expanded
  } = args
  if (!activeWorktreeId) {
    return
  }
  setSelectedPath(node.path)
  if (node.isDirectory) {
    if (!canToggleDirectories) {
      return
    }
    if (
      node.isJavaPackage &&
      node.segments &&
      node.segments.length > 1 &&
      !expanded?.has(node.path)
    ) {
      for (const segment of node.segments) {
        if (!expanded?.has(segment.path)) {
          toggleDir(activeWorktreeId, segment.path)
        }
      }
      return
    }
    toggleDir(activeWorktreeId, node.path)
    return
  }
  let escapesWorktree = false
  if (node.isSymlink) {
    // Resolve symlinks only on explicit activation because targets may be protected by macOS TCC.
    let target: { isDirectory: boolean; escapesWorktree?: boolean } | null = null
    try {
      target = await statPath(node.path)
    } catch {
      // Let the editor report unresolved target errors instead of dead-ending the click.
    }
    escapesWorktree = target?.escapesWorktree === true
    if (target?.isDirectory) {
      // A user's expand may start a stopped WSL distro.
      const loadedAsDirectory = await loadDir(node.path, node.depth, {
        force: true,
        failOnError: true,
        wakeWslDistro: true
      })
      if (loadedAsDirectory) {
        markPathAsDirectory(node.path)
        if (canToggleDirectories) {
          toggleDir(activeWorktreeId, node.path)
        }
      } else {
        toast.error(
          translate(
            'auto.components.right.sidebar.useFileExplorerHandlers.32cd9fd991',
            'Cannot open symlink target'
          )
        )
      }
      return
    }
  }
  let fileRuntimeEnvironmentId: string | null
  try {
    const route = requireMatchingFileExplorerOperationRoute(activeWorktreeId, node.operationOwner)
    fileRuntimeEnvironmentId = runtimeTargetEnvironmentId(route.target)
  } catch {
    toast.error(getFileExplorerOwnerUnresolvedMessage())
    return
  }
  openFile(
    {
      filePath: node.path,
      // Outside-project links use user-named absolute paths so reopening after restart preserves authorization.
      relativePath: escapesWorktree ? node.path : fileExplorerNodeTabRelativePath(node),
      worktreeId: activeWorktreeId,
      runtimeEnvironmentId: fileRuntimeEnvironmentId ?? undefined,
      ...(fileExplorerOwnerReadOnly(node.operationOwner) ? { readOnly: true } : {}),
      language: detectLanguage(node.name),
      mode: 'edit'
    },
    {
      preview: args.preview ?? true,
      // Hand focus to the editor even if rich-editor mounting finishes after the row takes browser focus.
      focusEditor: true,
      // Suppress runtime fallback for explicit local opens.
      suppressActiveRuntimeFallback: fileRuntimeEnvironmentId === null
    }
  )
}

export function useFileExplorerHandlers({
  activeWorktreeId,
  expanded,
  runtimeEnvironmentId,
  openFile,
  toggleDir,
  canToggleDirectories = true,
  loadDir,
  statPath,
  markPathAsDirectory,
  setSelectedPath
}: UseFileExplorerHandlersParams): UseFileExplorerHandlersReturn {
  const openNode = useCallback(
    (node: TreeNode) => {
      void activateFileExplorerNode({
        node,
        activeWorktreeId,
        runtimeEnvironmentId,
        openFile,
        toggleDir,
        canToggleDirectories,
        loadDir,
        statPath,
        markPathAsDirectory,
        setSelectedPath,
        expanded,
        preview: false
      })
    },
    [
      activeWorktreeId,
      expanded,
      runtimeEnvironmentId,
      canToggleDirectories,
      loadDir,
      markPathAsDirectory,
      openFile,
      statPath,
      toggleDir,
      setSelectedPath
    ]
  )

  const handleClick = useCallback((node: TreeNode) => setSelectedPath(node.path), [setSelectedPath])

  return { handleClick, handleDoubleClick: openNode }
}

import { useCallback, useMemo } from 'react'
import { getRelativePathInsideRoot } from '@/lib/path'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'

export function useExplorerRevealActiveFile(
  activeWorktreeId: string | null,
  worktreePath: string | null
): { canRevealActiveFile: boolean; onRevealActiveFile: () => void } {
  const activeFileId = useAppStoreKey('activeFileId')
  const openFiles = useAppStoreKey('openFiles')
  const activeFile = useMemo(
    () => openFiles.find((file) => file.id === activeFileId) ?? null,
    [openFiles, activeFileId]
  )
  const canRevealActiveFile = Boolean(
    activeWorktreeId &&
    worktreePath &&
    activeFile &&
    activeFile.worktreeId === activeWorktreeId &&
    (activeFile.mode === 'edit' || activeFile.mode === 'markdown-preview') &&
    getRelativePathInsideRoot(activeFile.filePath, worktreePath) !== null
  )
  const onRevealActiveFile = useCallback(() => {
    if (canRevealActiveFile && activeWorktreeId && activeFile) {
      appStoreActions.revealInExplorer(activeWorktreeId, activeFile.filePath)
    }
  }, [canRevealActiveFile, activeWorktreeId, activeFile])
  return { canRevealActiveFile, onRevealActiveFile }
}

import { useSyncExternalStore } from 'react'
import { useJavaWorkspace, type JavaWorkspaceView } from '@/lib/java-workspace/use-java-workspace'

const listeners = new Set<() => void>()
const visibility = new Map<string, boolean>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function metadataVisible(worktreeId: string): boolean {
  if (!visibility.has(worktreeId)) {
    try {
      visibility.set(
        worktreeId,
        localStorage.getItem(`orca.explorer.javaMetadata.${worktreeId}`) === 'true'
      )
    } catch {
      visibility.set(worktreeId, false)
    }
  }
  return visibility.get(worktreeId) ?? false
}

export function setJavaMetadataVisible(worktreeId: string, visible: boolean): void {
  visibility.set(worktreeId, visible)
  try {
    localStorage.setItem(`orca.explorer.javaMetadata.${worktreeId}`, String(visible))
  } catch {
    // The in-memory choice still applies when storage is unavailable.
  }
  listeners.forEach((listener) => listener())
}

export function useJavaExplorerOptions(worktreeId: string | null): {
  java: JavaWorkspaceView
  showJavaMetadata?: boolean
} {
  const java = useJavaWorkspace()
  const enabled = java.supported && java.config.mode === 'java' && java.worktreeId === worktreeId
  const showJavaMetadata = useSyncExternalStore(subscribe, () =>
    enabled && worktreeId ? metadataVisible(worktreeId) : undefined
  )
  return { java, showJavaMetadata }
}

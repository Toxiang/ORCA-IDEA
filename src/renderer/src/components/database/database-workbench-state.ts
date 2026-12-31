import { useSyncExternalStore } from 'react'

let openKey: string | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function databaseScopeKey(worktreeId: string, projectRoot: string): string {
  return JSON.stringify([worktreeId, projectRoot])
}

export function databaseWorkbenchOpenKey(): string | null {
  return openKey
}

export function openDatabaseWorkbench(key: string): void {
  if (openKey === key) {
    return
  }
  openKey = key
  emit()
}

export function closeDatabaseWorkbench(key?: string): void {
  if ((key !== undefined && openKey !== key) || openKey === null) {
    return
  }
  openKey = null
  emit()
}

export function useDatabaseWorkbenchOpen(key: string | null): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => key !== null && openKey === key,
    () => false
  )
}

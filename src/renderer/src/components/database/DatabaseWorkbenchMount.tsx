import { Suspense, useEffect, useRef } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  closeDatabaseWorkbench,
  databaseScopeKey,
  useDatabaseWorkbenchOpen
} from './database-workbench-state'

const DatabaseWorkbench = lazyWithRetry(() =>
  import('./DatabaseWorkbench').then((module) => ({ default: module.DatabaseWorkbench }))
)

/** Mounts the center SQL work surface without covering the left sidebar or right object tree. */
export function DatabaseWorkbenchMount(): React.JSX.Element | null {
  const java = useJavaWorkspace()
  const activeView = useAppStoreKey('activeView')
  const key =
    java.supported && java.config.mode === 'java' && java.worktreeId
      ? databaseScopeKey(java.worktreeId, java.projectRoot)
      : null
  const open = useDatabaseWorkbenchOpen(key)
  const previousKey = useRef<string | null>(key)
  useEffect(() => {
    if (previousKey.current !== key) {
      closeDatabaseWorkbench()
      previousKey.current = key
    }
  }, [key])
  useEffect(() => {
    if (activeView !== 'terminal') {
      closeDatabaseWorkbench()
    }
  }, [activeView])
  if (
    activeView !== 'terminal' ||
    !key ||
    !open ||
    !java.worktreeId ||
    !java.supported ||
    java.config.mode !== 'java'
  ) {
    return null
  }
  const api = window.api.database
  if (!api) {
    return null
  }
  return (
    <Suspense fallback={null}>
      <DatabaseWorkbench
        key={key}
        scopeKey={key}
        worktreeId={java.worktreeId}
        projectRoot={java.projectRoot}
        api={api}
      />
    </Suspense>
  )
}

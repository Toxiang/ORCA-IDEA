import { useState, useEffect, Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { JavaLibrarySource } from '../../../../../shared/java-navigation/java-navigation-contract'

const Viewer = lazy(() => import('./JavaLibraryViewer'))
export function JavaLibraryHost() {
  const id = useAppStoreKey('activeWorktreeId')
  const file = useAppStoreKey('activeFileId')
  const [source, setSource] = useState<JavaLibrarySource>()
  useEffect(() => {
    const show = (e: Event) => {
      const info = (e as CustomEvent<{ worktreeId: string; source: JavaLibrarySource }>).detail
      if (id === info.worktreeId) {
        setSource(info.source)
      }
    }
    window.addEventListener('orca-java-library', show)
    return () => {
      window.removeEventListener('orca-java-library', show)
      setSource(undefined)
    }
  }, [id, file])
  return source ? (
    <Suspense fallback={null}>
      <Viewer source={source} close={() => setSource(undefined)} />
    </Suspense>
  ) : null
}

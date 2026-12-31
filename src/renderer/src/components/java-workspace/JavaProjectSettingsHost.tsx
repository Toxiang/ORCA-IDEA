import { lazy, Suspense, useEffect, useState } from 'react'
import {
  subscribeProjectSettings,
  type ProjectSettingsSection
} from '@/lib/java-workspace/project-settings'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const Settings = lazy(() => import('./MavenSettingsDialog'))

export function JavaProjectSettingsHost(): React.JSX.Element | null {
  const java = useJavaWorkspace()
  const view = useAppStoreKey('activeView')
  const [section, setSection] = useState<ProjectSettingsSection>()
  const { worktreeId, projectRoot } = java
  useEffect(() => {
    setSection(undefined)
    return subscribeProjectSettings((id, page) => {
      if (id === worktreeId && view === 'terminal') {
        setSection(page)
      }
    })
  }, [worktreeId, projectRoot, view, java.config.mode])
  if (!section || !java.supported || java.config.mode !== 'java') {
    return null
  }
  return (
    <Suspense fallback={null}>
      <Settings
        key={worktreeId}
        java={java}
        initialSection={section}
        onClose={() => setSection(undefined)}
      />
    </Suspense>
  )
}

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaWorkspaceView, MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { openJavaProjectSettings } from '@/lib/java-workspace/project-settings'
import { MavenAnalysis } from './MavenAnalysis'
import { MavenEnvironment } from './MavenEnvironment'
import { SpringEndpoints } from './SpringEndpoints'

export function JavaRunEnvironmentDialog({
  java,
  onClose,
  onOpenSettings
}: {
  java: JavaWorkspaceView
  onClose: () => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="form" scrollable>
        <DialogHeader>
          <DialogTitle>{t('javaWorkspace.maven.environment', 'Environment')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaRun.toolbar.environmentDescription',
              'Project JDK, Maven discovery and environment details.'
            )}
          </DialogDescription>
        </DialogHeader>
        <MavenEnvironment java={java} defaultOpen />
        <DialogFooter>
          {!java.authorized && (
            <Button variant="secondary" className="mr-auto" onClick={() => void java.authorize()}>
              {t('javaWorkspace.maven.authorize', 'Allow Java import and project builds')}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              onClose()
              openJavaProjectSettings(java.worktreeId, 'jdk')
            }}
          >
            {t('javaWorkspace.sdk.project', 'Project JDK')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onClose()
              onOpenSettings()
            }}
          >
            {t('javaWorkspace.settings.title', 'Maven settings')}
          </Button>
          <Button onClick={onClose}>{t('javaWorkspace.action.cancel', 'Cancel')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function JavaRunSpringDialog({
  java,
  modules,
  onClose
}: {
  java: JavaWorkspaceView
  modules: MavenModule[]
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('javaRun.toolbar.springTitle', 'Spring endpoints and HTTP')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaRun.toolbar.springDescription',
              'Scan real Spring routes and send local HTTP requests with placeholder secrets.'
            )}
          </DialogDescription>
        </DialogHeader>
        <SpringEndpoints java={java} modules={modules} />
      </DialogContent>
    </Dialog>
  )
}

export function JavaRunAnalysisDialog({
  java,
  modules,
  canRun,
  onRun,
  onClose
}: {
  java: JavaWorkspaceView
  modules: MavenModule[]
  canRun: boolean
  onRun: (goals: string, pom: string, alsoMake: boolean) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('javaRun.tools.analysis', 'Dependency and plugin tools')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaWorkspace.maven.analysisDescription',
              'Analyze the dependency tree, effective POM, and plugin goals.'
            )}
          </DialogDescription>
        </DialogHeader>
        <MavenAnalysis
          java={java}
          modules={modules}
          canRun={canRun}
          onRun={onRun}
          includeSpring={false}
        />
      </DialogContent>
    </Dialog>
  )
}

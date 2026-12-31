import { useEffect, useState } from 'react'
import { Coffee, Package, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Tabs, TabsTrigger, TabsContent, TabsList } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectSettingsSection } from '@/lib/java-workspace/project-settings'
import type {
  JavaWorkspaceView,
  JavaWorkspaceConfig
} from '@/lib/java-workspace/use-java-workspace'
import type { MavenInspection } from '../../../../shared/java-navigation/java-tools'
import { JdkFields, MavenFields } from './JavaToolchainFields'

export default function MavenSettingsDialog({
  java,
  initialSection,
  onClose
}: {
  java: JavaWorkspaceView
  initialSection: ProjectSettingsSection
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [draft, setDraft] = useState(() => java.config)
  const [overrides, setOverrides] = useState(() => ({
    settingsFile: !!draft.settingsFile,
    localRepository: !!draft.localRepository
  }))
  const [model, setModel] = useState<MavenInspection>()
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')
  const { worktreeId, projectRoot } = java
  const defaultPom = java.model?.toolchain?.pom || ''
  function patch(changes: Partial<JavaWorkspaceConfig>) {
    setPending(true)
    setDraft((previous) => ({ ...previous, ...changes }))
  }
  useEffect(() => {
    const api = window.api.javaNavigation
    if (!worktreeId || !api) {
      return
    }
    let live = true
    const timer = setTimeout(() => {
      void (async () => {
        const config = { ...draft, pom: draft.pom || (!java.config.pom ? defaultPom : '') }
        await api
          .inspect({ worktreeId, projectRoot, executionHostId: 'local', config, previewOnly: true })
          .then(
            (result) => {
              if (live) {
                setModel(result)
                setError('')
              }
            },
            (reason: unknown) => {
              if (live) {
                setError(reason instanceof Error ? reason.message : String(reason))
              }
            }
          )
        if (live) {
          setPending(false)
        }
      })()
    }, 200)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [draft, worktreeId, projectRoot, defaultPom, java.config.pom])
  const tools = model?.toolchain
  const missing = t('javaWorkspace.maven.notDetected', 'Not detected')
  const jdk = t('javaWorkspace.sdk.project', 'Project JDK')
  const invalid =
    error ||
    (draft.javaHome &&
      !model?.javaHome &&
      t('javaWorkspace.sdk.badJdk', 'Select a JDK containing java, javac and release.')) ||
    (draft.mavenSource !== 'auto' &&
      !model?.mavenPath &&
      t(
        'javaWorkspace.sdk.badMaven',
        'The selected Maven installation or wrapper was not found.'
      )) ||
    (overrides.settingsFile &&
      (!draft.settingsFile || !tools?.settingsExists) &&
      t('javaWorkspace.sdk.badSettings', 'Choose an existing settings.xml file.')) ||
    (overrides.localRepository &&
      (!draft.localRepository || tools?.invalidRepository) &&
      t('javaWorkspace.sdk.badRepo', 'Use an absolute directory path for the local repository.'))
  const fields = { draft, model, patch }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        surface="opaque-panel"
        className="flex max-h-[min(90dvh,48rem)] w-[min(94vw,48rem)] flex-col overflow-hidden sm:max-w-none"
        data-java-project-settings=""
      >
        <DialogHeader className="shrink-0 border-b px-5 py-4 text-left">
          <DialogTitle>{t('javaWorkspace.sdk.title', 'Java project settings')}</DialogTitle>
          <DialogDescription className="truncate pr-6 font-mono text-xs" title={projectRoot}>
            {projectRoot}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={initialSection} className="min-h-0 gap-0">
          <TabsList
            className="mx-5 my-3 grid w-auto shrink-0 grid-cols-2"
            aria-label={t('javaWorkspace.sdk.title', 'Java project settings')}
          >
            <TabsTrigger value="jdk" className="min-w-0">
              <Coffee aria-hidden />
              <span className="truncate">
                {jdk} · {model?.javaVersion || (pending ? '…' : missing)}
              </span>
            </TabsTrigger>
            <TabsTrigger value="maven" className="min-w-0">
              <Package aria-hidden />
              <span className="truncate">
                Maven ·{' '}
                {tools?.mavenVersion ||
                  (pending
                    ? '…'
                    : model?.mavenPath
                      ? tools?.wrapper
                        ? 'Wrapper'
                        : t('javaWorkspace.sdk.unknown', 'Version unknown')
                      : missing)}
              </span>
            </TabsTrigger>
          </TabsList>
          <div className="scrollbar-sleek min-h-0 overflow-y-auto px-5 pt-1 pb-5">
            <TabsContent value="jdk">
              <JdkFields {...fields} />
            </TabsContent>
            <TabsContent value="maven">
              <MavenFields {...fields} overrides={overrides} setOverrides={setOverrides} />
            </TabsContent>
          </div>
        </Tabs>
        {!pending && invalid && (
          <p role="alert" className="shrink-0 px-5 pb-3 text-xs break-all text-destructive">
            {invalid}
          </p>
        )}
        <DialogFooter className="shrink-0 flex-row items-center border-t px-5 py-3">
          <Button
            type="button"
            className="mr-auto"
            variant="ghost"
            size="sm"
            onClick={() => {
              setOverrides({ settingsFile: false, localRepository: false })
              patch({
                javaHome: '',
                mavenHome: '',
                mavenSource: 'auto',
                pom: '',
                settingsFile: '',
                localRepository: ''
              })
            }}
          >
            <RotateCcw aria-hidden />
            {t('javaWorkspace.sdk.reset', 'Restore auto-detection')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t('javaWorkspace.action.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            data-java-project-save=""
            disabled={pending || !!invalid}
            onClick={() => {
              java.update({ ...draft, mode: java.config.mode, profiles: java.config.profiles })
              onClose()
            }}
          >
            {t('javaWorkspace.action.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

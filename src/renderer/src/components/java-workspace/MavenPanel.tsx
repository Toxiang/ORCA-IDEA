import { useState, type ReactNode } from 'react'
import { Info, Settings2 } from 'lucide-react'
import {
  MavenReload,
  MavenGoal,
  DependencyAnalyzer,
  MavenProfiles
} from '@/assets/idea-actions/java'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  useJavaWorkspace,
  type JavaWorkspaceView,
  type MavenModule
} from '@/lib/java-workspace/use-java-workspace'
import { MavenDeployConfirmation, includesMavenDeploy } from './MavenDeployConfirmation'
import { MavenModuleTree, MavenTreeBranch } from './MavenModuleTree'
import { openJavaProjectSettings } from '@/lib/java-workspace/project-settings'
import { MavenAnalysisDialog, MavenEnvironmentDialog, MavenGoalsDialog } from './MavenToolsDialogs'

type Task = { goals: string; pom?: string; alsoMake?: boolean }

function flattenModules(modules: MavenModule[]): MavenModule[] {
  return modules.flatMap((module) => [module, ...flattenModules(module.modules)])
}

export default function MavenPanel(): React.JSX.Element | null {
  const java = useJavaWorkspace()
  if (!java.supported || !java.worktreeId || java.config.mode !== 'java') {
    return null
  }
  return <WorkspaceMavenPanel key={java.worktreeId} java={java} />
}

function MavenToolbarButton({
  label,
  icon,
  onClick,
  disabled
}: {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function WorkspaceMavenPanel({ java }: { java: JavaWorkspaceView }): React.JSX.Element {
  const t = useTranslate()
  const [dialog, setDialog] = useState<'environment' | 'analysis' | 'goals' | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [deployTask, setDeployTask] = useState<Task>()
  const [pending, setPending] = useState<'authorize' | 'refresh' | 'run' | null>(null)
  const unsaved = useAppStoreKey('openFiles', (files) =>
    files.some((file) => file.worktreeId === java.worktreeId && file.isDirty)
  )
  const roots = java.model?.roots ?? []
  const modules = flattenModules(roots)
  const profiles = Array.from(new Set([...(java.model?.profiles ?? []), ...java.config.profiles]))
  const canRun =
    java.authorized &&
    java.build?.status !== 'running' &&
    !pending &&
    !java.loading &&
    roots.length > 0

  async function perform(
    operation: NonNullable<typeof pending>,
    action: () => Promise<void>
  ): Promise<void> {
    setPending(operation)
    try {
      await action()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(null)
    }
  }

  function execute(task: Task): void {
    if (canRun) {
      void perform('run', () => java.run(task.goals, task.pom, task.alsoMake))
    }
  }

  function requestRun(taskGoals: string, taskPom?: string, makeDependencies?: boolean): void {
    if (!canRun || !taskGoals.trim()) {
      return
    }
    const task = { goals: taskGoals.trim(), pom: taskPom, alsoMake: makeDependencies }
    if (includesMavenDeploy(task.goals)) {
      setDeployTask(task)
      return
    }
    execute(task)
  }

  const refreshLabel = t('javaWorkspace.maven.refresh', 'Refresh Maven projects')
  const settingsLabel = t('javaWorkspace.settings.title', 'Maven settings')
  const customGoalLabel = t('javaWorkspace.maven.customGoals', 'Maven goals')
  const environmentLabel = t('javaWorkspace.maven.environment', 'Environment')
  const analysisLabel = t('javaRun.tools.analysis', 'Dependency and plugin tools')
  const toolbarLabel = t('javaWorkspace.maven.toolbar', 'Maven actions')

  return (
    <section
      data-maven-panel=""
      aria-label="Maven"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
    >
      <div
        role="toolbar"
        aria-label={toolbarLabel}
        data-maven-toolbar=""
        className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1"
      >
        <MavenToolbarButton
          label={refreshLabel}
          icon={<MavenReload aria-hidden />}
          disabled={java.loading || pending !== null}
          onClick={() => {
            if (!java.loading && !pending) {
              void perform('refresh', java.refresh)
            }
          }}
        />
        <MavenToolbarButton
          label={customGoalLabel}
          icon={<MavenGoal aria-hidden />}
          disabled={modules.length === 0}
          onClick={() => setDialog('goals')}
        />
        <MavenToolbarButton
          label={analysisLabel}
          icon={<DependencyAnalyzer aria-hidden />}
          disabled={modules.length === 0}
          onClick={() => setDialog('analysis')}
        />
        <MavenToolbarButton
          label={environmentLabel}
          icon={<Info aria-hidden />}
          onClick={() => setDialog('environment')}
        />
        <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <MavenToolbarButton
          label={settingsLabel}
          icon={<Settings2 aria-hidden />}
          onClick={() => openJavaProjectSettings(java.worktreeId, 'maven')}
        />
      </div>
      <div
        className="flex shrink-0 items-center gap-1 border-b px-2 py-1 text-xs text-muted-foreground"
        data-project-toolchain=""
      >
        {(['jdk', 'maven'] as const).map((section) => {
          const jdk = section === 'jdk'
          const version = jdk ? java.model?.javaVersion : java.model?.toolchain?.mavenVersion
          const path = jdk ? java.model?.javaHome : java.model?.mavenPath
          return (
            <Button
              type="button"
              key={section}
              variant="ghost"
              size="xs"
              className="min-w-0 px-1.5"
              title={path}
              onClick={() => openJavaProjectSettings(java.worktreeId, section)}
            >
              <span className="truncate">
                {jdk ? 'JDK' : 'Maven'}{' '}
                {version ||
                  (java.loading
                    ? '…'
                    : path
                      ? java.model?.toolchain?.wrapper
                        ? 'Wrapper'
                        : t('javaWorkspace.sdk.unknown', 'Version unknown')
                      : t('javaWorkspace.maven.notDetected', 'Not detected'))}
              </span>
            </Button>
          )
        })}
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-1 py-1">
        {unsaved && (
          <p role="status" className="px-2 py-1 text-2xs text-muted-foreground">
            {t('javaWorkspace.build.unsaved', 'Unsaved changes. Maven builds the files on disk.')}
          </p>
        )}
        {!java.authorized && (
          <Button
            size="xs"
            variant="outline"
            className="my-1 h-auto min-h-7 w-full justify-start px-2 py-1 text-left text-xs whitespace-normal"
            disabled={pending !== null}
            onClick={() => void perform('authorize', java.authorize)}
          >
            {t('javaWorkspace.maven.authorize', 'Allow Java import and project builds')}
          </Button>
        )}
        {java.loading && (
          <div
            role="status"
            className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground"
          >
            <LoadingSpinner className="size-3.5" />
            {t('javaWorkspace.maven.loading', 'Reading Maven projects…')}
          </div>
        )}
        {java.error && (
          <p role="alert" className="px-2 py-2 text-xs break-words text-destructive">
            {java.error}
          </p>
        )}
        {!java.loading && !java.error && java.model && roots.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {t(
              'javaWorkspace.maven.noProjects',
              'No Maven POM found. Set a POM path in Maven settings to link a project.'
            )}
          </p>
        )}
        <MavenTreeBranch
          title={t('javaWorkspace.maven.profiles', 'Profiles')}
          defaultOpen
          icon={<MavenProfiles className="size-4 shrink-0" aria-hidden />}
        >
          {profiles.length === 0 ? (
            <p className="px-2 py-1 text-2xs text-muted-foreground/80">
              {t('javaWorkspace.maven.noProfiles', 'No profiles declared in the POM')}
            </p>
          ) : (
            profiles.map((profile) => {
              const checked = java.config.profiles.includes(profile)
              return (
                <label
                  key={profile}
                  className="flex h-7 min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <Checkbox
                    size="sm"
                    checked={checked}
                    onCheckedChange={(value) =>
                      java.update({
                        profiles:
                          value === true
                            ? Array.from(new Set([...java.config.profiles, profile]))
                            : java.config.profiles.filter((item) => item !== profile)
                      })
                    }
                  />
                  <span className="truncate" title={profile}>
                    {profile}
                  </span>
                </label>
              )
            })
          )}
        </MavenTreeBranch>
        {roots.map((root) => (
          <MavenModuleTree
            key={root.pom}
            module={root}
            canRun={canRun}
            onRun={requestRun}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            defaultOpen
          />
        ))}
      </div>
      {dialog === 'environment' && (
        <MavenEnvironmentDialog java={java} onClose={() => setDialog(null)} />
      )}
      {dialog === 'goals' && (
        <MavenGoalsDialog
          modules={modules}
          canRun={canRun}
          onRun={requestRun}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'analysis' && (
        <MavenAnalysisDialog
          java={java}
          modules={modules}
          canRun={canRun}
          onRun={requestRun}
          onClose={() => setDialog(null)}
        />
      )}
      {deployTask && (
        <MavenDeployConfirmation
          command={deployTask.goals}
          onCancel={() => setDeployTask(undefined)}
          onConfirm={() => {
            setDeployTask(undefined)
            execute(deployTask)
          }}
        />
      )}
    </section>
  )
}

import { useMemo, useState } from 'react'
import { Bug, EllipsisVertical, Globe, Info, Play, Plus, Power, Settings2 } from 'lucide-react'
import {
  StopJava,
  AttachJvm,
  DependencyAnalyzer,
  SpringEndpoints
} from '@/assets/idea-actions/java'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { JavaRunProfileSelect } from './JavaRunProfileSelect'
import { useRunSelection } from '@/lib/java-workspace/java-main-targets'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaRun } from '@/lib/java-workspace/use-java-run'
import { useJavaWorkspace, type MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { MavenDeployConfirmation, includesMavenDeploy } from './MavenDeployConfirmation'
import { openJavaProjectSettings } from '@/lib/java-workspace/project-settings'
import { JavaRunSettingsDialog } from './JavaRunSettingsDialog'
import { JavaRunToolbarButton as ToolbarButton } from './JavaRunToolbarButton'
import {
  JavaRunAnalysisDialog,
  JavaRunEnvironmentDialog,
  JavaRunSpringDialog
} from './JavaRunToolbarDialogs'
import { isJavaRunActive, useJavaRunStatus } from './java-run-status'

const MAX_PROFILES = 32

type ConfigDialog = 'edit' | 'new' | 'attach'
type MavenTask = { goals: string; pom?: string; alsoMake?: boolean }

function flattenModules(modules: MavenModule[]): MavenModule[] {
  return modules.flatMap((module) => [module, ...flattenModules(module.modules)])
}

export function JavaRunToolbar(): React.JSX.Element | null {
  const t = useTranslate()
  const java = useJavaWorkspace()
  const run = useJavaRun()
  const statusLabel = useJavaRunStatus(run.session?.status)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [configDialog, setConfigDialog] = useState<ConfigDialog | null>(null)
  const [environmentOpen, setEnvironmentOpen] = useState(false)
  const [springOpen, setSpringOpen] = useState(false)
  const [analysisOpen, setAnalysisOpen] = useState(false)
  const [mavenPending, setMavenPending] = useState(false)
  const [deployTask, setDeployTask] = useState<MavenTask>()
  const model = java.model
  const roots = model?.roots ?? []
  const modules = useMemo(() => flattenModules(model?.roots ?? []), [model])
  const {
    current,
    targets,
    automatic,
    selected,
    profileLabel,
    start,
    choose,
    editName,
    editConfig
  } = useRunSelection(java, modules, run)
  if (!java.supported || !java.worktreeId || java.config.mode !== 'java') {
    return null
  }

  const active = isJavaRunActive(run.session?.status)
  const currentPom = run.config.pom
  const runnableModules = modules.filter((module) => module.packaging !== 'pom')
  const moduleAvailable = !currentPom || runnableModules.some((module) => module.pom === currentPom)
  const remote = run.config.kind === 'attach'
  const canStart =
    java.authorized &&
    (!automatic || !!selected) &&
    !java.loading &&
    (remote || (runnableModules.length > 0 && moduleAvailable)) &&
    java.build?.status !== 'running' &&
    !active &&
    !starting &&
    !stopping
  const canStop = active && !stopping && run.session?.status !== 'stopping'
  const canMavenRun =
    java.authorized &&
    java.build?.status !== 'running' &&
    !java.loading &&
    !mavenPending &&
    roots.length > 0
  const attachConfig = {
    ...run.config,
    kind: 'attach' as const,
    host: run.config.kind === 'attach' ? (run.config.host ?? 'localhost') : 'localhost',
    port: run.config.kind === 'attach' ? (run.config.port ?? 5005) : 5005,
    pom: ''
  }
  const dialogConfig =
    configDialog === 'attach'
      ? attachConfig
      : configDialog === 'new'
        ? {
            ...run.config,
            args: '',
            vmArgs: '',
            env: '',
            rememberArgs: false,
            reloadMode: 'manual' as const
          }
        : editConfig
  const dialogName = configDialog === 'edit' ? editName : ''
  const dialogNames = run.profiles
    .filter((profile) => configDialog !== 'edit' || profile.key !== run.activeKey)
    .map((profile) => profile.name)

  async function act(
    operation: () => Promise<void>,
    setPending: (value: boolean) => void
  ): Promise<void> {
    setPending(true)
    try {
      await operation()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }

  function requestMavenRun(goals: string, pom: string, alsoMake: boolean): void {
    if (!canMavenRun || !goals.trim()) {
      return
    }
    const task = { goals: goals.trim(), pom, alsoMake }
    if (includesMavenDeploy(task.goals)) {
      setDeployTask(task)
      return
    }
    executeMavenRun(task)
  }

  function executeMavenRun(task: MavenTask): void {
    if (!canMavenRun) {
      return
    }
    setMavenPending(true)
    void java
      .run(task.goals, task.pom, task.alsoMake)
      .catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
      .finally(() => setMavenPending(false))
  }

  const notRemoteRunLabel = remote
    ? t('javaRun.toolbar.attachOnly', 'Attach configurations only connect to a running JVM')
    : t('javaRun.launch.run', 'Run')
  const debugLabel = remote
    ? t('javaRun.tools.attach', 'Attach')
    : t('javaRun.launch.debug', 'Debug')
  const stopLabel = remote ? t('javaRun.tools.detach', 'Detach') : t('javaRun.control.stop', 'Stop')
  const DebugAction = remote ? AttachJvm : Bug
  const moreLabel = t('javaRun.toolbar.more', 'More actions')
  const editConfigLabel = t('javaRun.toolbar.editConfig', 'Edit run configuration…')
  const environmentLabel = t('javaRun.toolbar.environment', 'Environment…')
  const springLabel = t('javaRun.tools.routes', 'Scan endpoints')
  const httpLabel = t('javaRun.toolbar.http', 'HTTP request…')

  return (
    <div className="@container flex min-w-0 flex-1 items-center justify-end">
      <section
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        aria-label={t('javaRun.toolbar.label', 'Java run actions')}
        data-java-run-toolbar=""
        data-java-run-launcher=""
        data-java-run-status={run.session?.status ?? ''}
        className="flex min-w-0 items-center gap-1.5"
      >
        <JavaRunProfileSelect
          run={run}
          targets={targets}
          selected={selected}
          label={profileLabel}
          choose={choose}
          onCreate={() => setConfigDialog('new')}
        />
        <ToolbarButton
          label={notRemoteRunLabel}
          action="run"
          icon={<Play className="size-4" aria-hidden />}
          disabled={!canStart || remote}
          className="@max-[48rem]:hidden text-muted-foreground"
          onClick={() => void act(() => start(false), setStarting)}
        />
        <ToolbarButton
          label={debugLabel}
          action="debug"
          icon={<DebugAction className="size-4" aria-hidden />}
          disabled={!canStart}
          className="@max-[48rem]:hidden text-muted-foreground"
          onClick={() => void act(() => start(true), setStarting)}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              aria-label={moreLabel}
              title={moreLabel}
              data-java-run-action="more"
              className="text-muted-foreground"
            >
              <EllipsisVertical className="size-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            side="bottom"
            sideOffset={6}
            className="w-60 max-w-[calc(100vw-2rem)]"
          >
            <DropdownMenuLabel className="truncate text-2xs">
              {profileLabel}
              {active ? ` · ${statusLabel}` : ''}
            </DropdownMenuLabel>
            <DropdownMenuItem
              disabled={!canStart || remote}
              onSelect={() => void act(() => start(false), setStarting)}
            >
              <Play aria-hidden />
              {t('javaRun.launch.run', 'Run')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canStart}
              onSelect={() => void act(() => start(true), setStarting)}
            >
              <DebugAction aria-hidden />
              {debugLabel}
            </DropdownMenuItem>
            {active && (
              <DropdownMenuItem
                disabled={!canStop}
                onSelect={() => void act(() => run.control('stop'), setStopping)}
              >
                <StopJava aria-hidden />
                {stopLabel}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfigDialog('edit')}>
              <Settings2 aria-hidden />
              {editConfigLabel}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={run.profiles.filter((profile) => !profile.temporary).length >= MAX_PROFILES}
              onSelect={() => setConfigDialog('new')}
            >
              <Plus aria-hidden />
              {t('javaRun.tools.newRun', 'New configuration')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfigDialog('attach')}>
              <AttachJvm aria-hidden />
              {t('javaRun.toolbar.attach', 'Attach to remote JVM…')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setEnvironmentOpen(true)}>
              <Info aria-hidden />
              {environmentLabel}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setSpringOpen(true)}>
              <SpringEndpoints aria-hidden />
              {springLabel}…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setSpringOpen(true)}>
              <Globe aria-hidden />
              {httpLabel}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={modules.length === 0}
              onSelect={() => setAnalysisOpen(true)}
            >
              <DependencyAnalyzer aria-hidden />
              {t('javaRun.tools.analysis', 'Dependency and plugin tools')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openJavaProjectSettings(java.worktreeId, 'maven')}>
              <Settings2 aria-hidden />
              {t('javaWorkspace.settings.title', 'Maven settings')}
            </DropdownMenuItem>
            {!java.authorized && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void java.authorize()}>
                  <Power aria-hidden />
                  {t(
                    'javaRun.launch.authorizationRequired',
                    'Authorize this workspace to run or debug Java applications.'
                  )}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {active && (
          <ToolbarButton
            label={stopLabel}
            action="stop"
            icon={<StopJava className="size-3.5" aria-hidden />}
            disabled={!canStop}
            className="text-destructive"
            onClick={() => void act(() => run.control('stop'), setStopping)}
          />
        )}
      </section>
      {configDialog && (
        <JavaRunSettingsDialog
          config={dialogConfig}
          name={dialogName}
          names={dialogNames}
          remove={
            configDialog === 'edit' &&
            !active &&
            (current?.temporary || run.profiles.filter((profile) => !profile.temporary).length > 1)
              ? run.remove
              : undefined
          }
          onSave={(name, patch) => {
            if (configDialog === 'edit' || automatic) {
              run.rename(name)
            } else {
              run.add(name)
            }
            run.update(patch)
          }}
          onClose={() => setConfigDialog(null)}
          modules={modules}
          targets={targets}
        />
      )}
      {environmentOpen && (
        <JavaRunEnvironmentDialog
          java={java}
          onClose={() => setEnvironmentOpen(false)}
          onOpenSettings={() => openJavaProjectSettings(java.worktreeId, 'maven')}
        />
      )}
      {springOpen && (
        <JavaRunSpringDialog java={java} modules={modules} onClose={() => setSpringOpen(false)} />
      )}
      {analysisOpen && (
        <JavaRunAnalysisDialog
          java={java}
          modules={modules}
          canRun={canMavenRun}
          onRun={requestMavenRun}
          onClose={() => setAnalysisOpen(false)}
        />
      )}
      {deployTask && (
        <MavenDeployConfirmation
          command={deployTask.goals}
          onCancel={() => setDeployTask(undefined)}
          onConfirm={() => {
            const task = deployTask
            setDeployTask(undefined)
            executeMavenRun(task)
          }}
        />
      )}
    </div>
  )
}

import { useState } from 'react'
import { Bug, Play, Settings2, Plus } from 'lucide-react'
import { StopJava } from '@/assets/idea-actions/java'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaRun } from '@/lib/java-workspace/use-java-run'
import type { JavaWorkspaceView, MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { JavaRunSettingsDialog } from './JavaRunSettingsDialog'
import { isJavaRunActive, useJavaRunStatus } from './java-run-status'

const AUTO_MODULE = 'workspace-auto'

export function JavaRunLauncher({
  java,
  modules
}: {
  java: JavaWorkspaceView
  modules: MavenModule[]
}): React.JSX.Element {
  const t = useTranslate()
  const run = useJavaRun()
  const statusLabel = useJavaRunStatus(run.session?.status)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const active = isJavaRunActive(run.session?.status)
  const currentPom = run.config.pom
  const runnableModules = modules.filter((module) => module.packaging !== 'pom')
  const moduleAvailable = !currentPom || runnableModules.some((module) => module.pom === currentPom)
  const defaultPom = run.defaultPom
  const defaultModule = runnableModules.find((module) => module.pom === defaultPom)
  const autoLabel = defaultModule
    ? t('javaRun.launch.autoTarget', 'Auto · {{name}}', { name: defaultModule.name })
    : t('javaRun.launch.autoModule', 'Auto-select module')
  const remote = run.config.kind === 'attach'
  const current = run.profiles.find((p) => p.key === run.activeKey)
  const [creating, setCreating] = useState(false)
  const canStart =
    java.authorized &&
    !java.loading &&
    (remote || (runnableModules.length > 0 && moduleAvailable)) &&
    java.build?.status !== 'running' &&
    !active &&
    !starting &&
    !stopping
  const settingsLabel = t('javaRun.tools.settings', 'Run configuration')
  const moduleLabel = t('javaRun.launch.module', 'Launch module')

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

  return (
    <section
      aria-label="Spring Boot"
      data-java-run-launcher=""
      className="mb-2 grid gap-2 border-b border-border px-1 pb-2"
    >
      <div className="flex min-w-0 items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate text-xs font-medium">
          {remote
            ? 'Remote JVM'
            : run.config.kind === 'junit'
              ? 'JUnit'
              : run.config.kind === 'main'
                ? 'Java Main'
                : 'Spring Boot'}
        </h3>
        {active && !java.loading && (
          <span role="status" className="text-2xs text-muted-foreground">
            {statusLabel}
          </span>
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('javaRun.tools.newRun', 'New configuration')}
          disabled={run.profiles.filter((p) => !p.temporary).length >= 32}
          onClick={() => {
            setCreating(true)
            setSettingsOpen(true)
          }}
        >
          <Plus aria-hidden />
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={settingsLabel}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{settingsLabel}</TooltipContent>
        </Tooltip>
      </div>
      <Select value={run.activeKey} onValueChange={run.select}>
        <SelectTrigger
          size="xs"
          className="w-full min-w-0"
          aria-label={t('javaRun.tools.profile', 'Select configuration')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {run.profiles.map((p) => (
            <SelectItem value={p.key} key={p.key}>
              {p.name} {p.temporary ? t('javaRun.tools.temporary', 'Temporary') : ''}{' '}
              {isJavaRunActive(run.sessions[p.key]?.status) ? '●' : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {remote ? (
        <span className="truncate text-xs font-mono text-muted-foreground">
          {run.config.host}:{run.config.port}
        </span>
      ) : (
        <Select
          value={currentPom || AUTO_MODULE}
          onValueChange={(value) => run.update({ pom: value === AUTO_MODULE ? '' : value })}
          disabled={active || starting || java.loading || runnableModules.length === 0}
        >
          <SelectTrigger
            aria-label={moduleLabel}
            size="xs"
            className="w-full min-w-0"
            title={currentPom || defaultPom || undefined}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={AUTO_MODULE}>{autoLabel}</SelectItem>
            {!moduleAvailable && (
              <SelectItem value={currentPom} disabled>
                {currentPom}
              </SelectItem>
            )}
            {runnableModules.map(({ name, pom }) => (
              <SelectItem key={pom} value={pom} title={pom}>
                {name} <span className="text-muted-foreground">· {pom}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {run.config.kind === 'junit' && (
        <span title={run.config.test} className="truncate text-xs font-mono text-muted-foreground">
          {run.config.test}
        </span>
      )}
      {run.config.kind === 'junit' && (
        <label className="flex items-center gap-2 text-2xs text-muted-foreground">
          <Checkbox
            checked={!!run.config.coverage}
            disabled={active}
            onCheckedChange={(checked) => run.update({ coverage: checked === true })}
          />
          {t('javaRun.coverage.enable', 'Collect coverage (JaCoCo)')}
        </label>
      )}
      <div className="flex flex-wrap items-center gap-1">
        {!remote && (
          <Button
            size="xs"
            variant="secondary"
            disabled={!canStart}
            onClick={() => void act(() => run.start(false), setStarting)}
          >
            <Play aria-hidden />
            {t('javaRun.launch.run', 'Run')}
          </Button>
        )}
        <Button
          size="xs"
          variant="outline"
          disabled={!canStart}
          onClick={() => void act(() => run.start(true), setStarting)}
        >
          <Bug aria-hidden />
          {remote ? t('javaRun.tools.attach', 'Attach') : t('javaRun.launch.debug', 'Debug')}
        </Button>
        {active && (
          <Button
            size="xs"
            variant="ghost"
            disabled={stopping || run.session?.status === 'stopping'}
            onClick={() => void act(() => run.control('stop'), setStopping)}
          >
            <StopJava aria-hidden />
            {remote ? t('javaRun.tools.detach', 'Detach') : t('javaRun.control.stop', 'Stop')}
          </Button>
        )}
      </div>
      {!java.authorized && (
        <p className="text-2xs text-muted-foreground">
          {t(
            'javaRun.launch.authorizationRequired',
            'Authorize this workspace to run or debug Java applications.'
          )}
        </p>
      )}
      {!java.loading && runnableModules.length > 0 && !moduleAvailable && (
        <p className="text-2xs text-muted-foreground">
          {t('javaRun.launch.moduleUnavailable', 'Choose a module from the current Maven project.')}
        </p>
      )}
      {settingsOpen && (
        <JavaRunSettingsDialog
          config={
            creating
              ? {
                  ...run.config,
                  args: '',
                  vmArgs: '',
                  env: '',
                  rememberArgs: false,
                  reloadMode: 'manual'
                }
              : run.config
          }
          name={creating ? '' : (current?.name ?? '')}
          names={run.profiles.filter((p) => creating || p.key !== run.activeKey).map((p) => p.name)}
          remove={
            !creating &&
            !active &&
            (current?.temporary || run.profiles.filter((p) => !p.temporary).length > 1)
              ? run.remove
              : undefined
          }
          onSave={(name, patch) => {
            if (creating) {
              run.add(name)
            } else {
              run.rename(name)
            }
            run.update(patch)
          }}
          onClose={() => {
            setCreating(false)
            setSettingsOpen(false)
          }}
        />
      )}
    </section>
  )
}

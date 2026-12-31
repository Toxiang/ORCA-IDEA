import { useEffect, useRef, useState } from 'react'
import { Bug, PanelBottomClose } from 'lucide-react'
import {
  RunConsole,
  JUnitConfiguration,
  RunCoverage,
  ViewBreakpoints
} from '@/assets/idea-actions/java'
import { JavaSessionStatusIcon } from './JavaSessionStatusIcon'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaRun } from '@/lib/java-workspace/use-java-run'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import type { JavaFrame, JavaRunView } from '../../../../shared/java-navigation/java-run'
import { JavaDebugControls } from './JavaDebugControls'
import { JavaBreakpoints, JavaDebugInspector } from './JavaDebugInspector'
import { SessionTabs } from './JavaDebugTools'
import { JavaTestTree } from './JavaTestTree'
import { JavaHotReload } from './JavaHotReload'
import { useJavaRunStatus } from './java-run-status'
import { JavaCoverageNoticeBanner, JavaCoveragePanel } from './JavaCoveragePanel'
import { useJavaCoverageFreshness } from './use-java-coverage-freshness'

type RunView = 'tests' | 'coverage' | 'output' | 'debugger' | 'breakpoints'

export function JavaRunPane({
  worktreeId,
  id,
  onClose
}: {
  worktreeId: string
  id: string
  onClose?: () => void
}): React.JSX.Element | null {
  const java = useJavaWorkspace()
  const run = useJavaRun()
  if (!java.supported || java.config.mode !== 'java' || java.worktreeId !== worktreeId) {
    return null
  }
  return (
    <JavaRunContents
      key={run.session?.id}
      run={run}
      id={id}
      authorized={java.authorized}
      onClose={onClose}
    />
  )
}

function JavaRunContents({
  run,
  id,
  authorized,
  onClose
}: {
  run: JavaRunView
  id: string
  authorized: boolean
  onClose?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { session, breakpoints } = run
  const status = useJavaRunStatus(session?.status)
  const paused = session?.status === 'paused'
  const [selected, setSelected] = useState<RunView>(
    paused ? 'debugger' : session ? 'output' : 'breakpoints'
  )
  const [wasPaused, setWasPaused] = useState(paused)
  const hasResults = Boolean(session?.results?.length)
  const [hadResults, setHadResults] = useState(false)
  const hasCoverage = Boolean(session?.coverage)
  const [hadCoverage, setHadCoverage] = useState(false)
  if (hadResults !== hasResults) {
    setHadResults(hasResults)
    if (hasResults) {
      setSelected('tests')
    }
  }
  if (hadCoverage !== hasCoverage) {
    setHadCoverage(hasCoverage)
    if (hasCoverage) {
      setSelected('coverage')
    }
  }
  const [pending, setPending] = useState(false)
  useJavaCoverageFreshness(run)
  if (paused !== wasPaused) {
    setWasPaused(paused)
    if (paused) {
      setSelected('debugger')
    }
  }

  async function perform(operation: () => Promise<void>): Promise<void> {
    setPending(true)
    try {
      await operation()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }

  function selectFrame(frame: JavaFrame, index: number): void {
    void perform(async () => {
      if (session?.frame !== index) {
        await run.control('frame', index)
      }
      if (frame.relativePath && frame.line > 0) {
        await run.reveal(frame.relativePath, frame.line)
      }
    })
  }

  const title =
    session?.debug || !session ? t('javaRun.launch.debug', 'Debug') : t('javaRun.launch.run', 'Run')
  const currentProfile = run.profiles.find((profile) => profile.key === run.activeKey)
  const sessionLabel = session ? (currentProfile?.name ?? title) : title

  return (
    <Tabs
      id={id}
      aria-label={title}
      data-java-run-console=""
      value={selected}
      onValueChange={(value) => {
        if (
          value === 'tests' ||
          value === 'coverage' ||
          value === 'output' ||
          value === 'debugger' ||
          value === 'breakpoints'
        ) {
          setSelected(value)
        }
      }}
      className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-0 bg-background"
    >
      <div
        data-java-session-toolbar=""
        className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-2"
      >
        {session && <JavaSessionStatusIcon status={session.status} />}
        <span className="min-w-0 max-w-48 truncate text-xs font-medium">{sessionLabel}</span>
        {session && (
          <span
            title={session.pom}
            className="@max-[38rem]:hidden min-w-0 max-w-40 truncate font-mono text-2xs text-muted-foreground"
          >
            {session.pom}
          </span>
        )}
        <div className="scrollbar-none ml-auto flex min-w-0 items-center gap-1 overflow-x-auto">
          {session && (
            <>
              <span
                role="status"
                className={
                  session.status === 'failed'
                    ? '@max-[28rem]:hidden text-xs text-destructive'
                    : '@max-[28rem]:hidden text-xs text-muted-foreground'
                }
              >
                {status}
              </span>
              <JavaDebugControls
                session={session}
                pending={pending}
                onControl={(action) => void perform(() => run.control(action))}
              />
              {session.debug &&
                (!session.kind || session.kind === 'boot' || session.kind === 'main') &&
                (paused || session.status === 'running') && (
                  <JavaHotReload
                    authorized={authorized}
                    pending={pending}
                    reload={run.reload}
                    result={session.reload}
                  />
                )}
            </>
          )}
        </div>
        {onClose && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-toolbar"
                className="ml-1 shrink-0"
                aria-label={t('workspaceBottomTools.collapseTool', 'Collapse tool window')}
                onClick={onClose}
              >
                <PanelBottomClose className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6}>
              {t('workspaceBottomTools.collapseTool', 'Collapse tool window')}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      <SessionTabs run={run} />
      <div className="scrollbar-sleek flex shrink-0 items-center gap-2 overflow-x-auto border-b border-border px-2 py-1">
        <TabsList size="segmented" aria-label={title}>
          <TabsTrigger value="output" className="gap-1">
            <RunConsole aria-hidden className="size-3.5 shrink-0" />
            {t('javaRun.console.output', 'Output')}
          </TabsTrigger>
          {session?.kind === 'junit' && (
            <TabsTrigger value="tests" className="gap-1">
              <JUnitConfiguration aria-hidden className="size-3.5 shrink-0" />
              {t('javaRun.tools.tests', 'Tests')}
            </TabsTrigger>
          )}
          {session?.kind === 'junit' && (
            <TabsTrigger value="coverage" className="gap-1">
              <RunCoverage aria-hidden className="size-3.5 shrink-0" />
              {t('javaRun.coverage.title', 'Coverage')}
              {session.coverage?.stale ? ` · ${t('javaRun.coverage.staleBadge', 'Stale')}` : ''}
            </TabsTrigger>
          )}
          {session?.debug && (
            <TabsTrigger value="debugger" className="gap-1">
              <Bug aria-hidden className="size-3.5 shrink-0" />
              {t('javaRun.console.debugger', 'Debugger')}
            </TabsTrigger>
          )}
          <TabsTrigger value="breakpoints" className="gap-1">
            <ViewBreakpoints aria-hidden className="size-3.5 shrink-0" />
            {t('javaRun.breakpoints.title', 'Breakpoints')}
          </TabsTrigger>
        </TabsList>
      </div>
      {session?.kind === 'junit' && <JavaCoverageNoticeBanner session={session} />}
      {session?.kind === 'junit' && (
        <TabsContent value="tests" className="min-h-0">
          <JavaTestTree run={run} />
        </TabsContent>
      )}
      {session?.kind === 'junit' && (
        <TabsContent value="coverage" className="min-h-0">
          <JavaCoveragePanel run={run} session={session} />
        </TabsContent>
      )}
      <TabsContent value="output" className="min-h-0">
        <JavaRunOutput output={session?.output ?? ''} />
      </TabsContent>
      {session?.debug && (
        <TabsContent value="debugger" forceMount className="min-h-0 data-[state=inactive]:hidden">
          <JavaDebugInspector
            session={session}
            run={run}
            pending={pending}
            onSelectFrame={selectFrame}
          />
        </TabsContent>
      )}
      <TabsContent value="breakpoints" className="min-h-0">
        <JavaBreakpoints
          run={run}
          breakpoints={breakpoints}
          onReveal={(breakpoint) =>
            void perform(() => run.reveal(breakpoint.relativePath, breakpoint.line))
          }
          onRemove={(breakpoint) => run.toggle(breakpoint.relativePath, breakpoint.line)}
        />
      </TabsContent>
    </Tabs>
  )
}

function JavaRunOutput({ output }: { output: string }): React.JSX.Element {
  const t = useTranslate()
  const ref = useRef<HTMLDivElement>(null)
  const followOutput = useRef(true)
  useEffect(() => {
    if (ref.current && followOutput.current) {
      ref.current.scrollTop = ref.current.scrollHeight
    }
  }, [output])
  return (
    <div
      ref={ref}
      tabIndex={0}
      aria-label={t('javaRun.console.output', 'Output')}
      className="scrollbar-sleek h-full overflow-auto px-3 py-2 font-mono text-xs focus-visible:outline-ring"
      onScroll={(event) => {
        const node = event.currentTarget
        followOutput.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24
      }}
    >
      {output ? (
        <pre className="whitespace-pre-wrap break-all">{output}</pre>
      ) : (
        <p className="font-sans text-muted-foreground">
          {t('javaRun.console.noOutput', 'No output yet.')}
        </p>
      )}
    </div>
  )
}

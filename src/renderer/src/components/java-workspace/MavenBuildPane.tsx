import { useEffect, useRef, useState } from 'react'
import { PanelBottomClose, RotateCcw, Square } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaWorkspace, type MavenBuild } from '@/lib/java-workspace/use-java-workspace'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import { includesMavenDeploy, MavenDeployConfirmation } from './MavenDeployConfirmation'
import { openMavenProblem } from './maven-problem-location'

export function MavenBuildPane({
  worktreeId,
  buildId,
  id,
  onClose
}: {
  worktreeId: string
  buildId: string
  id: string
  onClose?: () => void
}): React.JSX.Element | null {
  const java = useJavaWorkspace()
  if (java.worktreeId !== worktreeId || java.build?.id !== buildId) {
    return null
  }
  return (
    <MavenBuildContents
      java={java}
      build={java.build}
      worktreeId={worktreeId}
      id={id}
      onClose={onClose}
    />
  )
}

function MavenBuildContents({
  java,
  build,
  worktreeId,
  id,
  onClose
}: {
  java: ReturnType<typeof useJavaWorkspace>
  build: MavenBuild
  worktreeId: string
  id: string
  onClose?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const outputRef = useRef<HTMLDivElement>(null)
  const followOutput = useRef(true)
  const [view, setView] = useState<'output' | 'problems'>('output')
  const [busy, setBusy] = useState(false)
  const [confirmDeploy, setConfirmDeploy] = useState(false)
  const running = build.status === 'running'

  useEffect(() => {
    const output = outputRef.current
    if (output && followOutput.current) {
      output.scrollTop = output.scrollHeight
    }
  }, [build.output, view])

  async function perform(operation: () => Promise<void>): Promise<void> {
    setBusy(true)
    try {
      await operation()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const status = {
    running: t('javaWorkspace.build.running', 'Running'),
    success: t('javaWorkspace.build.success', 'Succeeded'),
    failed: t('javaWorkspace.build.failed', 'Failed'),
    cancelled: t('javaWorkspace.build.cancelled', 'Cancelled')
  }[build.status]

  return (
    <section
      id={id}
      aria-label={t('javaWorkspace.build.title', 'Build')}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
    >
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1">
        <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <Button
            size="xs"
            variant="ghost"
            data-active={view === 'output'}
            aria-pressed={view === 'output'}
            className="data-[active=true]:bg-accent"
            onClick={() => setView('output')}
          >
            {t('javaWorkspace.build.output', 'Output')}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            data-active={view === 'problems'}
            aria-pressed={view === 'problems'}
            className="data-[active=true]:bg-accent"
            onClick={() => setView('problems')}
          >
            {t('javaWorkspace.build.problems', 'Problems ({{count}})', {
              count: build.problems.length
            })}
          </Button>
          {build.tests && (
            <span className="px-1 text-xs text-muted-foreground">
              {t(
                'javaWorkspace.build.tests',
                'Tests {{total}} · Failed {{failed}} · Skipped {{skipped}}',
                build.tests
              )}
            </span>
          )}
          <span
            role="status"
            className={`ml-auto px-1 text-xs ${build.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {status}
          </span>
          {running ? (
            <Button
              size="xs"
              variant="ghost"
              disabled={busy}
              onClick={() => void perform(java.cancel)}
            >
              <Square aria-hidden />
              {t('javaWorkspace.build.stop', 'Stop')}
            </Button>
          ) : (
            <Button
              size="xs"
              variant="ghost"
              disabled={busy || !java.authorized}
              onClick={() => {
                if (includesMavenDeploy(build.command)) {
                  setConfirmDeploy(true)
                } else {
                  void perform(java.rerun)
                }
              }}
            >
              <RotateCcw aria-hidden />
              {t('javaWorkspace.build.rerun', 'Rerun')}
            </Button>
          )}
        </div>
        {onClose && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0"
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
      {view === 'output' ? (
        <div
          ref={outputRef}
          tabIndex={0}
          aria-label={t('javaWorkspace.build.output', 'Output')}
          className="scrollbar-sleek min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-xs focus-visible:outline-ring"
          onScroll={(event) => {
            const output = event.currentTarget
            followOutput.current = output.scrollHeight - output.scrollTop - output.clientHeight < 24
          }}
        >
          <pre className="whitespace-pre-wrap break-all text-muted-foreground">{build.command}</pre>
          <pre className="mt-1 whitespace-pre-wrap break-all">{build.output}</pre>
        </div>
      ) : (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-1">
          {build.problems.length === 0 ? (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {t('javaWorkspace.build.noProblems', 'No file problems reported')}
            </p>
          ) : (
            <ul>
              {build.problems.map((problem) => {
                const path =
                  relativePathInsideRoot(java.projectRoot, problem.filePath) ?? problem.filePath
                return (
                  <li
                    key={JSON.stringify([
                      problem.filePath,
                      problem.line,
                      problem.column,
                      problem.message
                    ])}
                  >
                    <Button
                      variant="ghost"
                      className="h-auto w-full items-start justify-start gap-2 px-2 py-1 text-left text-xs font-normal whitespace-normal"
                      onClick={() =>
                        void openMavenProblem(problem, worktreeId, hostId).catch((error) =>
                          toast.error(error instanceof Error ? error.message : String(error))
                        )
                      }
                    >
                      <span className="min-w-0 break-all font-mono text-muted-foreground">
                        {path}:{problem.line}:{problem.column}
                      </span>
                      <span className="min-w-0 break-words">{problem.message}</span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
      {confirmDeploy && (
        <MavenDeployConfirmation
          command={build.command}
          onCancel={() => setConfirmDeploy(false)}
          onConfirm={() => {
            setConfirmDeploy(false)
            void perform(java.rerun)
          }}
        />
      )}
    </section>
  )
}

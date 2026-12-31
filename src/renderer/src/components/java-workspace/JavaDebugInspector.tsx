import { X } from 'lucide-react'
import { StackFrame, CurrentFrame } from '@/assets/idea-actions/java'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { javaBreakpointState } from '@/lib/java-workspace/java-breakpoint-state'
import type {
  JavaBreakpoint,
  JavaFrame,
  JavaRunSession,
  JavaRunView
} from '../../../../shared/java-navigation/java-run'
import { JavaWatches, JavaThreadTools, BreakpointOptions, ExceptionOptions } from './JavaDebugTools'
import { JavaExpression, JavaVariableList } from './JavaDebugVariables'
import { JavaDebugSpecials } from './JavaDebugSpecials'
import { JavaDebugHitNotice } from './JavaDebugHitNotice'

function debuggerRowKey(occurrences: Map<string, number>, identity: string): string {
  const occurrence = (occurrences.get(identity) ?? 0) + 1
  occurrences.set(identity, occurrence)
  return `${identity}:${occurrence}`
}

function DebugSection({
  title,
  detail,
  children,
  className
}: {
  title: string
  detail?: string
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section
      className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden', className)}
      aria-label={title}
    >
      <h3 className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-3 py-1 text-xs font-medium">
        {title}
        {detail && (
          <span title={detail} className="truncate font-normal text-muted-foreground">
            {detail}
          </span>
        )}
      </h3>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-1 py-1">{children}</div>
    </section>
  )
}

export function JavaDebugInspector({
  session,
  run,
  pending,
  onSelectFrame
}: {
  session: JavaRunSession
  run: JavaRunView
  pending: boolean
  onSelectFrame: (frame: JavaFrame, index: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const paused = session.status === 'paused'
  const frames = paused ? session.frames : []
  const frameOccurrences = new Map<string, number>()
  const pausedHelp = t(
    'javaRun.inspect.pauseToInspect',
    'Pause the debugger to inspect the current thread.'
  )
  const frameTitle = t('javaRun.inspect.frames', 'Call stack')
  const variableTitle = t('javaRun.inspect.variables', 'Variables')
  const watchTitle = t('javaRun.tools.watches', 'Watches')
  const [narrowPane, setNarrowPane] = useState<'stack' | 'variables' | 'watches'>('stack')
  const paneClass = (pane: 'stack' | 'variables' | 'watches'): string =>
    narrowPane === pane ? 'flex' : 'hidden @min-[42rem]:flex'
  const panes = [
    { id: 'stack' as const, label: frameTitle },
    { id: 'variables' as const, label: variableTitle },
    { id: 'watches' as const, label: watchTitle }
  ]

  return (
    <div
      data-java-debug-inspector=""
      data-java-debug-session={session.id}
      data-java-debug-pause={session.pauseId ?? ''}
      data-java-debug-frame={session.frame}
      className="@container flex h-full min-h-0 flex-col"
    >
      <div
        role="tablist"
        aria-label={t('javaRun.console.debugger', 'Debugger')}
        className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1 @min-[42rem]:hidden"
      >
        {panes.map((pane) => (
          <Button
            key={pane.id}
            role="tab"
            aria-selected={narrowPane === pane.id}
            size="xs"
            variant={narrowPane === pane.id ? 'secondary' : 'ghost'}
            onClick={() => setNarrowPane(pane.id)}
          >
            {pane.label}
          </Button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden @min-[42rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,0.9fr)] @min-[42rem]:divide-x @min-[42rem]:divide-border">
        <DebugSection
          title={frameTitle}
          detail={paused ? session.reason || session.thread : undefined}
          className={paneClass('stack')}
        >
          {paused && <JavaThreadTools run={run} />}
          {frames.length > 0 ? (
            <ul>
              {frames.map((frame, index) => {
                const current = index === session.frame
                const FrameIcon = current ? CurrentFrame : StackFrame
                const identity = JSON.stringify([frame.name, frame.relativePath, frame.line])
                return (
                  <li key={debuggerRowKey(frameOccurrences, identity)}>
                    <Button
                      variant="ghost"
                      size="xs"
                      data-current={current}
                      aria-current={current || undefined}
                      aria-disabled={pending || undefined}
                      className="h-auto min-h-6 w-full justify-start gap-2 px-2 text-left font-mono font-normal data-[current=true]:bg-accent"
                      title={
                        frame.relativePath
                          ? `${frame.name} · ${frame.relativePath}:${frame.line}`
                          : frame.name
                      }
                      onClick={() => {
                        if (!pending) {
                          onSelectFrame(frame, index)
                        }
                      }}
                    >
                      <FrameIcon className="size-3.5 shrink-0" aria-hidden />
                      <span className="min-w-0 truncate">{frame.name}</span>
                      {frame.relativePath && (
                        <span className="ml-auto max-w-[52%] shrink-0 truncate text-muted-foreground">
                          {frame.relativePath.split('/').at(-1)}:{frame.line}
                        </span>
                      )}
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {paused ? t('javaRun.inspect.noFrames', 'No stack frames reported.') : pausedHelp}
            </p>
          )}
        </DebugSection>
        <DebugSection
          key={`${session.id}:${session.pauseId}:${session.frame}`}
          title={variableTitle}
          detail={
            paused
              ? t(
                  'javaRun.inspect.readOnly',
                  'Inspect fields, arrays and operators; edit primitive and String values'
                )
              : undefined
          }
          className={paneClass('variables')}
        >
          {paused ? (
            <>
              {session.hit && <JavaDebugHitNotice hit={session.hit} />}
              <JavaExpression run={run} disabled={pending || !frames[session.frame]} />
              {session.variables.length > 0 ? (
                <JavaVariableList variables={session.variables} expand={run.expand} run={run} />
              ) : (
                <p className="px-2 py-1 text-xs text-muted-foreground">
                  {t('javaRun.inspect.noVariables', 'No variables in the selected frame.')}
                </p>
              )}
            </>
          ) : (
            <p className="px-2 py-1 text-xs text-muted-foreground">{pausedHelp}</p>
          )}
        </DebugSection>
        <DebugSection
          title={watchTitle}
          detail={paused ? undefined : pausedHelp}
          className={paneClass('watches')}
        >
          {paused ? (
            run.watches.length > 0 ? (
              <div className="px-1 py-1">
                <JavaWatches run={run} />
              </div>
            ) : (
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t(
                  'javaRun.inspect.noWatches',
                  'No watch expressions. Evaluate an expression in Variables and press the eye button to add one.'
                )}
              </p>
            )
          ) : (
            <p className="px-2 py-1 text-xs text-muted-foreground">{pausedHelp}</p>
          )}
        </DebugSection>
      </div>
    </div>
  )
}

export function JavaBreakpoints({
  run,
  breakpoints,
  onReveal,
  onRemove
}: {
  run: JavaRunView
  breakpoints: JavaBreakpoint[]
  onReveal: (breakpoint: JavaBreakpoint) => void
  onRemove: (breakpoint: JavaBreakpoint) => void
}): React.JSX.Element {
  const t = useTranslate()
  const removeLabel = t('javaRun.breakpoints.remove', 'Remove breakpoint')
  return (
    <div className="scrollbar-sleek h-full overflow-y-auto px-1 py-1">
      <Button variant="ghost" size="xs" onClick={run.mute} aria-pressed={!!run.muted}>
        {run.muted
          ? t('javaRun.tools.unmute', 'Enable breakpoints')
          : t('javaRun.tools.mute', 'Mute all line breakpoints')}
      </Button>
      <ExceptionOptions run={run} />
      <JavaDebugSpecials run={run} />
      {breakpoints.length === 0 ? (
        <p className="px-2 py-1 text-xs text-muted-foreground">
          {t(
            'javaRun.breakpoints.empty',
            'Click the editor gutter beside a line to set a breakpoint.'
          )}
        </p>
      ) : (
        <ul>
          {breakpoints.map((breakpoint) => {
            const state = javaBreakpointState(breakpoint, run)
            const pending = state === 'pending'
            const location = `${breakpoint.relativePath}:${breakpoint.line}`
            return (
              <li key={location} className="flex min-w-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  className="min-w-0 flex-1 justify-start px-2 font-mono font-normal"
                  title={location}
                  onClick={() => onReveal(breakpoint)}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'orca-java-breakpoint relative flex size-4 shrink-0 items-center justify-center',
                      `orca-java-breakpoint-${state}`,
                      breakpoint.log && 'orca-java-log'
                    )}
                  />
                  {pending && <span>{t('javaRun.tools.pending', 'Pending binding')}</span>}
                  <span className="truncate">{location}</span>
                  <span className="max-w-[45%] truncate text-muted-foreground">
                    {[
                      breakpoint.disabled ? '⊘' : '',
                      breakpoint.condition,
                      breakpoint.hit ? `#${breakpoint.hit}` : '',
                      breakpoint.log
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </Button>
                <BreakpointOptions point={breakpoint} run={run} />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t(
                        'javaRun.breakpoints.removeAt',
                        'Remove breakpoint at {{location}}',
                        { location }
                      )}
                      onClick={() => onRemove(breakpoint)}
                    >
                      <X aria-hidden />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{removeLabel}</TooltipContent>
                </Tooltip>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

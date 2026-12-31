import { Pause } from 'lucide-react'
import { StepInto, StepOut, StepOver, ResumeJava, StopJava } from '@/assets/idea-actions/java'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaRunAction, JavaRunSession } from '../../../../shared/java-navigation/java-run'
import { isJavaRunActive } from './java-run-status'

export function JavaDebugControls({
  session,
  pending,
  onControl
}: {
  session: JavaRunSession
  pending: boolean
  onControl: (action: JavaRunAction) => void
}): React.JSX.Element {
  const t = useTranslate()
  const paused = session.status === 'paused'
  const actions = [
    ...(session.debug
      ? ([
          {
            action: 'continue',
            label: t('javaRun.control.continue', 'Continue'),
            icon: ResumeJava,
            enabled: paused
          },
          {
            action: 'pause',
            label: t('javaRun.control.pause', 'Pause'),
            icon: Pause,
            enabled: session.status === 'running'
          },
          {
            action: 'stepInto',
            label: t('javaRun.control.stepInto', 'Step into'),
            icon: StepInto,
            enabled: paused
          },
          {
            action: 'stepOver',
            label: t('javaRun.control.stepOver', 'Step over'),
            icon: StepOver,
            enabled: paused
          },
          {
            action: 'stepOut',
            label: t('javaRun.control.stepOut', 'Step out'),
            icon: StepOut,
            enabled: paused
          }
        ] as const)
      : []),
    {
      action: 'stop',
      label:
        session.kind === 'attach'
          ? t('javaRun.tools.detach', 'Detach')
          : t('javaRun.control.stop', 'Stop'),
      icon: StopJava,
      enabled: isJavaRunActive(session.status) && session.status !== 'stopping'
    } as const
  ]
  return (
    <div
      role="group"
      aria-label={t('javaRun.control.label', 'Session controls')}
      className="flex shrink-0 items-center gap-1"
    >
      {actions.map(({ action, label, icon: Icon, enabled }) => {
        const disabled = !enabled || pending
        return (
          <Tooltip key={action}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-toolbar"
                aria-label={label}
                aria-disabled={disabled}
                className="aria-disabled:opacity-50"
                onClick={() => {
                  if (!disabled) {
                    onControl(action)
                  }
                }}
              >
                <Icon aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

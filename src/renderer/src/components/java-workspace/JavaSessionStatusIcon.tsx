import { Loader2, Pause, Play } from 'lucide-react'
import { RunBuilding, RunFailed, RunStopped } from '@/assets/idea-actions/java'
import type { JavaRunSession } from '../../../../shared/java-navigation/java-run'
import { useJavaRunStatus } from './java-run-status'

const sessionIcons = {
  building: RunBuilding,
  starting: Loader2,
  running: Play,
  paused: Pause,
  stopping: Loader2,
  stopped: RunStopped,
  failed: RunFailed
}

export function JavaSessionStatusIcon({ status }: { status: JavaRunSession['status'] }) {
  const label = useJavaRunStatus(status)
  const Icon = sessionIcons[status]
  return (
    <span className="inline-flex shrink-0" title={label} role="img" aria-label={label}>
      <Icon
        aria-hidden
        className={
          status === 'starting' || status === 'stopping'
            ? 'size-3.5 motion-safe:animate-spin'
            : 'size-3.5'
        }
      />
    </span>
  )
}

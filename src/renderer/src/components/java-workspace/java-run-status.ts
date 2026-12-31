import { useTranslate } from '@/i18n/use-translate'
import type { JavaRunSession } from '../../../../shared/java-navigation/java-run'

type RunStatus = JavaRunSession['status']

export function isJavaRunActive(status: RunStatus | undefined): boolean {
  return status !== undefined && status !== 'stopped' && status !== 'failed'
}

export function useJavaRunStatus(status: RunStatus | undefined): string {
  const t = useTranslate()
  switch (status) {
    case 'building':
      return t('javaRun.status.building', 'Building')
    case 'starting':
      return t('javaRun.status.starting', 'Starting')
    case 'running':
      return t('javaRun.status.running', 'Running')
    case 'paused':
      return t('javaRun.status.paused', 'Paused')
    case 'stopping':
      return t('javaRun.status.stopping', 'Stopping')
    case 'stopped':
      return t('javaRun.status.stopped', 'Stopped')
    case 'failed':
      return t('javaRun.status.failed', 'Failed')
    default:
      return ''
  }
}

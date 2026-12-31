import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { currentWindowKind } from '@/lib/workspace/ownership/window-ownership-identity'

export function supportsMavenToolWindows(): boolean {
  const kind = currentWindowKind()
  return !isWebClientLocation() && (kind === 'main' || kind === 'project' || kind === 'workspace')
}

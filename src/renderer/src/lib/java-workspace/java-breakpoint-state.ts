import type { JavaBreakpoint, JavaRunView } from '../../../../shared/java-navigation/java-run'

export function javaBreakpointState(
  point: JavaBreakpoint,
  { muted, session }: Pick<JavaRunView, 'muted' | 'session'>
): 'disabled' | 'muted' | 'pending' | 'bound' | 'enabled' {
  if (point.disabled) {
    return 'disabled'
  }
  if (muted) {
    return 'muted'
  }
  if (!session?.debug || !['paused', 'running'].includes(session.status)) {
    return 'enabled'
  }
  const className = point.relativePath
    .replace(/^.*?\bsrc\/(?:main|test)\/java\//, '')
    .replace(/\.java$/, '')
    .replaceAll('/', '.')
  return session.bound?.includes(`${className}:${point.line}`) ? 'bound' : 'pending'
}

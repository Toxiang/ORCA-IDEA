import type { JavaBreakpoint, JavaRunSession } from '../../../../shared/java-navigation/java-run'
export function livePoints() {
  const pending = new Map<string, Map<string, JavaBreakpoint[]>>()
  return {
    forSession(id: string, points: JavaBreakpoint[], moved?: string, old?: JavaBreakpoint[]) {
      if (moved) {
        const files = pending.get(id) ?? new Map<string, JavaBreakpoint[]>()
        if (!files.has(moved)) {
          files.set(moved, old?.filter((p) => p.relativePath === moved) ?? [])
        }
        pending.set(id, files)
      }
      const frozen = pending.get(id)
      return frozen
        ? [...points.filter((p) => !frozen.has(p.relativePath)), ...[...frozen.values()].flat()]
        : points
    },
    changed(next: JavaRunSession, prev?: JavaRunSession) {
      if (next.status === 'failed' || next.status === 'stopped') {
        pending.delete(next.id)
      }
      if (next.reload?.status === 'success' && prev?.reload?.status === 'running') {
        return pending.delete(next.id)
      }
      return false
    }
  }
}

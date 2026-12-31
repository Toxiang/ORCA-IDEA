export type ProjectSettingsSection = 'jdk' | 'maven'
type Listener = (worktreeId: string, section: ProjectSettingsSection) => void
const listeners = new Set<Listener>()

export function openJavaProjectSettings(
  worktreeId: string | null,
  section: ProjectSettingsSection
): void {
  if (worktreeId) {
    for (const listener of listeners) {
      listener(worktreeId, section)
    }
  }
}

export function subscribeProjectSettings(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

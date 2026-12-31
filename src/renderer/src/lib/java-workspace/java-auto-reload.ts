import { toast } from 'sonner'
import { ORCA_EDITOR_FILE_SAVED_EVENT } from '@/components/editor/autosave/editor-autosave'
import { editorSavedEventView } from '@/components/editor/save/commands/editor-saved-event-view'
import { useAppStore } from '@/store'
import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import type { JavaRunView } from '../../../../shared/java-navigation/java-run'
import { javaWorkspace } from './workspace-state'

export function observeHotSwap(
  worktreeId: string,
  root: string,
  key: string,
  id: string,
  read: () => JavaRunView,
  apply: (compile: boolean) => Promise<void>
) {
  const workspace = javaWorkspace(worktreeId, root)
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let lastBuild = workspace.read().build?.id
  function ready() {
    const session = read().sessions[key]
    const java = workspace.read()
    return (
      !disposed &&
      session?.id === id &&
      ['running', 'paused'].includes(session.status) &&
      java.authorized &&
      java.config.mode === 'java'
    )
  }
  const mode = () => read().profiles.find((p) => p.key === key)?.config.reloadMode
  function trigger(compile: boolean) {
    if (ready()) {
      if (read().sessions[key]?.reload?.status === 'running') {
        clearTimeout(timer)
        timer = setTimeout(() => trigger(compile), 500)
        return
      }
      void apply(compile).catch((e) => toast.error(String(e)))
    }
  }
  function saved(event: Event) {
    if (!ready() || (mode() !== 'ask' && mode() !== 'auto')) {
      return
    }
    const file = editorSavedEventView(
      useAppStore.getState().openFiles,
      event instanceof CustomEvent ? event.detail : null
    )
    if (
      !file ||
      file.worktreeId !== worktreeId ||
      !relativePathInsideRoot(root, file.filePath)
        ?.replaceAll('\\', '/')
        .match(/(?:^|\/)src\/main\/java\/.+\.java$/)
    ) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!ready()) {
        return
      }
      if (mode() === 'auto') {
        trigger(true)
      } else if (mode() === 'ask') {
        const name = read().profiles.find((p) => p.key === key)?.name
        toast(`${name} · 已保存 Java 文件，是否热部署？`, {
          id,
          action: { label: '热部署', onClick: () => trigger(true) }
        })
      }
    }, 650)
  }
  const off = workspace.subscribe(() => {
    const build = workspace.read().build
    if (!build || build.id === lastBuild || build.status !== 'success') {
      return
    }
    lastBuild = build.id
    if (mode() === 'auto' && /\b(compile|package|install|verify|test)\b/.test(build.command)) {
      clearTimeout(timer)
      trigger(false)
    }
  })
  window.addEventListener(ORCA_EDITOR_FILE_SAVED_EVENT, saved)
  return () => {
    disposed = true
    window.removeEventListener(ORCA_EDITOR_FILE_SAVED_EVENT, saved)
    off()
    clearTimeout(timer)
    toast.dismiss(id)
  }
}

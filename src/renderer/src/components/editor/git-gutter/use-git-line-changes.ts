import { useEffect, useState } from 'react'
import type { editor } from 'monaco-editor'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { useAppStore } from '@/store'
import { useAppStoreEntry, useAppStoreKey } from '@/store/use-app-store-keys'
import { firstOpenFileById } from '@/store/slices/editor/tabs/workspace-editor-files'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import {
  getRuntimeGitDiff,
  gitDiffEncodingFromSettings
} from '@/runtime/source-control/git/runtime-git-diff-client'
import { findTaskFolderGitMemberForPath } from '../../../../../shared/project/task-folder/task-folder-git-member-path'
import { resolveGitBlameTarget } from '../blame/git-blame-target'
import { canUseChangesModeForFile } from '../view-mode/editor-panel-file-mode'
import { repoFileHasGitBaseline } from '../view-mode/changes-mode-git-baseline'
import { gitLineChanges, MAX_GUTTER_LENGTH, type LineChange } from './git-line-changes'

export type ChangeSnapshot = { model: editor.ITextModel; version: number; changes: LineChange[] }

function resolveTarget(fileId: string) {
  const state = useAppStore.getState()
  const file = firstOpenFileById(state.openFiles, fileId)
  if (!file || !canUseChangesModeForFile(file) || !repoFileHasGitBaseline(state, file)) {
    return null
  }
  const owner = resolveGitBlameTarget(state, file)
  if (!owner) {
    return null
  }
  const member =
    owner.git.target.kind === 'local'
      ? findTaskFolderGitMemberForPath(
          findWorktreeById(state, file.worktreeId, 'local')?.taskFolderMembers,
          file.filePath
        )
      : null
  return {
    git: member ? { ...owner.git, worktreePath: member.checkoutPath, worktreeId: null } : owner.git,
    taskFolderWorktreeId: member ? file.worktreeId : undefined,
    key: member ? file.worktreeId : (owner.git.worktreeId ?? file.worktreeId),
    relativePath: member?.relativePath ?? owner.relativePath,
    statusPath: member ? file.relativePath : owner.relativePath
  }
}

export function useGitLineChanges(
  ed: editor.IStandaloneCodeEditor,
  fileId: string
): ChangeSnapshot | null {
  const [snapshot, setSnapshot] = useState<ChangeSnapshot | null>(null)
  const [focused, setFocused] = useState(() => ed.hasTextFocus())
  const active = useAppStoreKey('activeFileId', (id) => id === fileId)
  const filePath = useAppStoreKey(
    'openFiles',
    (files) => firstOpenFileById(files, fileId)?.filePath
  )
  const host = useAppStoreKey('activeWorkspaceExecutionHostId')
  const target = active || focused ? resolveTarget(fileId) : null
  const key = target?.key ?? null
  const head = useAppStoreEntry('gitStatusHeadByWorktree', key)
  const status = useAppStoreEntry('gitStatusByWorktree', key, (entries) => {
    const entry =
      entries?.find((e) => e.path === target?.statusPath && e.area === 'staged') ??
      entries?.find((e) => e.path === target?.statusPath)
    if (entry?.conflictKind || entry?.submodule) {
      return 'skip'
    }
    if (entry?.status === 'renamed' && entry.oldPath && entry.area === 'staged') {
      return `rename:${entry.oldPath}`
    }
    if (entry?.status === 'added' || entry?.status === 'untracked') {
      return 'new'
    }
    return entry?.status
  })
  const encoding = useAppStoreKey('settings', (s) => s?.diffFileEncoding)
  const guess = useAppStoreKey('settings', (s) => s?.diffGuessFileEncoding)

  useEffect(() => {
    const enter = ed.onDidFocusEditorText(() => setFocused(true))
    const leave = ed.onDidBlurEditorText(() => setFocused(false))
    return () => {
      enter.dispose()
      leave.dispose()
    }
  }, [ed])

  useEffect(() => {
    setSnapshot(null)
    const model = ed.getModel()
    if (!key || status === 'skip' || !model || model.getValueLength() > MAX_GUTTER_LENGTH) {
      return
    }
    const resolved = resolveTarget(fileId)
    if (!resolved || resolved.key !== key) {
      return
    }
    let disposed = false
    let timer: number | undefined
    let base: string | undefined
    let generation = 0
    const update = () => {
      if (
        disposed ||
        model.isDisposed() ||
        ed.getModel() !== model ||
        base === undefined ||
        model.getValueLength() > MAX_GUTTER_LENGTH
      ) {
        return
      }
      const value = model.getValue(monaco.editor.EndOfLinePreference.LF)
      const changes = gitLineChanges(base, value)
      setSnapshot(changes.length ? { model, version: model.getVersionId(), changes } : null)
    }
    const load = async () => {
      const request = ++generation
      const oldPath = status?.startsWith('rename:') ? status.slice(7) : undefined
      try {
        const result = await getRuntimeGitDiff(
          resolved.git,
          {
            filePath: resolved.relativePath,
            staged: !!oldPath,
            compareAgainstHead: true,
            oldPath
          },
          {
            taskFolderWorktreeId: resolved.taskFolderWorktreeId,
            encoding: gitDiffEncodingFromSettings({
              diffFileEncoding: encoding,
              diffGuessFileEncoding: guess
            })
          }
        )
        if (disposed || request !== generation) {
          return
        }
        const original =
          result.kind === 'text' && !result.largeDiffRenderLimit
            ? result.originalContent
            : undefined
        // A missing blob alone is not proof of a new file (ignored files and plain folders).
        base = original === '' && !status && result.modifiedContent !== '' ? undefined : original
        if (base === undefined) {
          setSnapshot(null)
          return
        }
        update()
      } catch {
        if (!disposed && request === generation) {
          base = undefined
          setSnapshot(null)
        }
      }
    }
    const onEdit = ed.onDidChangeModelContent(() => {
      setSnapshot(null)
      window.clearTimeout(timer)
      timer = window.setTimeout(update, 160)
    })
    const onModel = ed.onDidChangeModel(() => setSnapshot(null))
    const win = ed.getDomNode()?.ownerDocument.defaultView
    win?.addEventListener('focus', load)
    void load()
    return () => {
      disposed = true
      window.clearTimeout(timer)
      onEdit.dispose()
      onModel.dispose()
      win?.removeEventListener('focus', load)
    }
  }, [ed, fileId, filePath, host, key, head, status, encoding, guess])
  return snapshot
}

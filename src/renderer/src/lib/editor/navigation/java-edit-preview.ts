import { getDiskBaselineSignature } from '../../../../../shared/file-write/disk-baseline-signature'
import type * as Monaco from 'monaco-editor'
import type {
  JavaEditorRequest,
  JavaFileEdits,
  JavaFix
} from '../../../../../shared/java-navigation/java-tools'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { areSameFilePaths } from './definition-candidate-ranking'
import { resolveModelNavContext } from './monaco-navigation-context'
import { javaEditorRequest } from './java-language-features'
import { isJavaSemanticContext, javaNavigationApi } from './java-semantic-query'
import { javaWorkspace } from '../../java-workspace/workspace-state'
import { translate as t } from '@/i18n/i18n'
import { toast } from 'sonner'
export type JavaEditPreview = {
  worktreeId: string
  title: string
  name?: string
  load: (name: string) => Promise<JavaFix[]>
  apply: (fix: JavaFix) => Promise<void>
}
export const previewEvent = 'orca:javaEditPreview'
export function editText(file: JavaFileEdits) {
  const lines = file.before.split('\n')
  const starts = [0]
  for (const line of lines) {
    starts.push(starts.at(-1)! + line.length + 1)
  }
  const offset = (p: { line: number; character: number }) => {
    if (
      !Number.isInteger(p.line) ||
      !Number.isInteger(p.character) ||
      p.line < 0 ||
      p.line >= lines.length ||
      p.character < 0 ||
      p.character > lines[p.line].length
    ) {
      throw new Error('编辑范围已失效')
    }
    return starts[p.line] + p.character
  }
  const edits = file.edits
    .map((e) => ({ from: offset(e.range.start), to: offset(e.range.end), text: e.newText }))
    .sort((a, b) => b.from - a.from || b.to - a.to)
  let end = file.before.length
  let result = ''
  for (const e of edits) {
    if (e.to > end || e.to < e.from) {
      throw new Error('编辑范围重叠')
    }
    result = e.text + file.before.slice(e.to, end) + result
    end = e.from
  }
  return file.before.slice(0, end) + result
}
export function bindJavaEdits(
  monaco: typeof Monaco,
  editor: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel
) {
  const labels = {
    rename: t('javaRun.tools.rename', 'Rename symbol'),
    format: t('javaRun.tools.format', 'Format Java'),
    imports: t('javaRun.tools.imports', 'Organize imports'),
    quickfix: t('javaRun.tools.quickfix', 'Quick fix')
  }
  return (Object.keys(labels) as (keyof typeof labels)[]).map((op, i) =>
    editor.addAction({
      id: `orca.java.${op}`,
      label: labels[op],
      contextMenuGroupId: '1_modification',
      contextMenuOrder: i + 1,
      run: () => {
        const ctx = resolveModelNavContext(model)
        const pos = editor.getPosition()
        const api = javaNavigationApi()
        if (!api || !pos || !isJavaSemanticContext(ctx) || ctx.mode === 'diff') {
          return
        }
        const { worktreeId, worktreePath } = ctx
        const valid = () => {
          const state = javaWorkspace(worktreeId, worktreePath).read()
          return (
            state.authorized &&
            state.config.mode === 'java' &&
            useAppStore.getState().activeWorktreeId === worktreeId
          )
        }
        if (!valid()) {
          toast.error('请先授权本地 Java 工程')
          return
        }
        const req: JavaEditorRequest = javaEditorRequest(model, ctx, op, pos)
        function check() {
          if (!valid() || model.isDisposed() || model.getVersionId() !== req.documentVersion) {
            throw new Error('编辑器已变化，请重新预览')
          }
        }
        const detail: JavaEditPreview = {
          worktreeId,
          title: labels[op],
          name: op === 'rename' ? (model.getWordAtPosition(pos)?.word ?? '') : undefined,
          async load(name) {
            check()
            const result = await api.edit({ ...req, newName: name })
            check()
            return result.fixes ?? []
          },
          async apply(fix) {
            check()
            const planned: { file: JavaFileEdits; after: string; id: string; disk: string }[] = []
            for (const file of fix.files) {
              const after = editText(file)
              const disk = await ctx.host.readFile(file.filePath)
              if (!disk || disk.isBinary) {
                throw new Error(file.relativePath)
              }
              const id = await appStoreActions.openFile(
                {
                  worktreeId,
                  relativePath: file.relativePath,
                  filePath: file.filePath,
                  language: 'java',
                  mode: 'edit'
                },
                { focusEditor: false }
              )
              if (!id) {
                throw new Error(file.relativePath)
              }
              planned.push({ file, after, id, disk: disk.content })
            }
            const equal = (a: string, b: string) =>
              a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n')
            const state = useAppStore.getState()
            const updates = planned.map(({ id, file, after, disk }) => {
              const current = state.openFiles.find((f) => f.id === id)
              const targets = monaco.editor.getModels().filter((m) => {
                const c = resolveModelNavContext(m)
                return (
                  c?.worktreeId === worktreeId &&
                  c.mode !== 'diff' &&
                  areSameFilePaths(c.filePath, file.filePath, worktreePath)
                )
              })
              const draft = state.editorDrafts[id]
              const signature = getDiskBaselineSignature(disk)
              if (
                !current ||
                current.readOnly ||
                (current.lastKnownDiskSignature !== undefined &&
                  current.lastKnownDiskSignature !== signature) ||
                (current.lastKnownDiskSignature === undefined &&
                  (current.isDirty || !equal(disk, file.before))) ||
                !valid() ||
                targets.some((m) => !equal(m.getValue(), file.before)) ||
                !equal(draft ?? targets[0]?.getValue() ?? disk, file.before)
              ) {
                throw new Error(`内容已变化，请重新预览 ${file.relativePath}`)
              }
              return () => {
                if (current.lastKnownDiskSignature === undefined) {
                  appStoreActions.setLastKnownDiskSignature(id, signature)
                }
                for (const target of targets) {
                  target.pushStackElement()
                  target.pushEditOperations(
                    [],
                    file.edits.map(({ range: { start, end }, newText }) => ({
                      range: new monaco.Range(
                        start.line + 1,
                        start.character + 1,
                        end.line + 1,
                        end.character + 1
                      ),
                      text: newText
                    })),
                    () => null
                  )
                  target.pushStackElement()
                }
                appStoreActions.setEditorDraft(id, after)
                appStoreActions.markFileDirty(id, true)
              }
            })
            for (const update of updates) {
              update()
            }
          }
        }
        window.dispatchEvent(new CustomEvent(previewEvent, { detail }))
      }
    })
  )
}

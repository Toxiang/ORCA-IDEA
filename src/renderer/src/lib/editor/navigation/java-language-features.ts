import type * as Monaco from 'monaco-editor'
import type {
  JavaEditorRequest,
  JavaProposal
} from '../../../../../shared/java-navigation/java-tools'
import type { JavaNavigationRange } from '../../../../../shared/java-navigation/java-navigation-contract'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { javaWorkspace } from '../../java-workspace/workspace-state'
import { resolveModelNavContext } from './monaco-navigation-context'
import {
  isJavaSemanticContext,
  javaNavigationApi,
  javaNavigationSessionArgs
} from './java-semantic-query'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'

function range({ start, end }: JavaNavigationRange): Monaco.IRange {
  return {
    startLineNumber: start.line + 1,
    startColumn: start.character + 1,
    endLineNumber: end.line + 1,
    endColumn: end.character + 1
  }
}
export function javaEditorRequest(
  model: Monaco.editor.ITextModel,
  ctx: ResolvedEditorNavContext,
  operation: JavaEditorRequest['operation'],
  pos?: Monaco.IPosition
): JavaEditorRequest {
  return {
    ...javaNavigationSessionArgs(ctx),
    kind: 'definition',
    operation,
    requestId: createNonSecureContextUuid(),
    filePath: ctx.filePath,
    relativePath: ctx.relativePath,
    languageId: 'java',
    documentText: operation === 'close' ? '' : model.getValue(),
    documentVersion: model.getVersionId(),
    position: { line: (pos?.lineNumber ?? 1) - 1, character: (pos?.column ?? 1) - 1 }
  }
}
function proposal(
  monaco: typeof Monaco,
  item: JavaProposal,
  fallback: Monaco.IRange
): Monaco.languages.CompletionItem {
  const k = monaco.languages.CompletionItemKind
  const kinds = [
    k.Text,
    k.Text,
    k.Method,
    k.Function,
    k.Constructor,
    k.Field,
    k.Variable,
    k.Class,
    k.Interface,
    k.Module,
    k.Property,
    k.Unit,
    k.Value,
    k.Enum,
    k.Keyword,
    k.Snippet,
    k.Color,
    k.File,
    k.Reference,
    k.Folder,
    k.EnumMember,
    k.Constant,
    k.Struct,
    k.Event,
    k.Operator,
    k.TypeParameter
  ]
  return {
    label: item.label,
    kind: kinds[item.kind ?? 0] ?? k.Text,
    detail: item.detail,
    sortText: item.sortText,
    filterText: item.filterText,
    insertText: item.textEdit?.newText ?? item.insertText ?? item.label,
    insertTextRules:
      item.insertTextFormat === 2
        ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
        : undefined,
    range: item.textEdit?.range ? range(item.textEdit.range) : fallback,
    additionalTextEdits: item.additionalTextEdits?.map((edit) => ({
      range: range(edit.range),
      text: edit.newText
    }))
  }
}

export function javaCompletion(monaco: typeof Monaco): Monaco.IDisposable {
  return monaco.languages.registerCompletionItemProvider('java', {
    triggerCharacters: ['.', '@', ':'],
    async provideCompletionItems(model, pos, _context, token) {
      const ctx = resolveModelNavContext(model)
      const api = javaNavigationApi()
      if (!api || !isJavaSemanticContext(ctx) || token.isCancellationRequested) {
        return null
      }
      const state = javaWorkspace(ctx.worktreeId, ctx.worktreePath).read()
      if (state.config.mode !== 'java' || !state.authorized) {
        return null
      }
      const args = javaEditorRequest(model, ctx, 'completion', pos)
      const cancel = token.onCancellationRequested(
        () => void api.cancel({ requestId: args.requestId }).catch(() => {})
      )
      try {
        const { items } = await api.edit(args)
        if (
          !items ||
          token.isCancellationRequested ||
          model.isDisposed() ||
          model.getVersionId() !== args.documentVersion
        ) {
          return null
        }
        const word = model.getWordUntilPosition(pos)
        const fallback = new monaco.Range(
          pos.lineNumber,
          word.startColumn,
          pos.lineNumber,
          pos.column
        )
        return { suggestions: items.map((item) => proposal(monaco, item, fallback)) }
      } catch {
        return null
      } finally {
        cancel.dispose()
      }
    }
  })
}

export function trackJavaDiagnostics(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel
): () => void {
  const ctx = resolveModelNavContext(model)
  const api = javaNavigationApi()
  if (!api || !isJavaSemanticContext(ctx)) {
    return () => {}
  }
  const state = javaWorkspace(ctx.worktreeId, ctx.worktreePath)
  const owner = 'orca-jdt'
  let enabled = false
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: string | undefined
  function clear(): void {
    clearTimeout(timer)
    if (pending) {
      void api?.cancel({ requestId: pending }).catch(() => {})
    }
    pending = undefined
    if (!model.isDisposed()) {
      monaco.editor.setModelMarkers(model, owner, [])
    }
  }
  const schedule = (): void => {
    clear()
    if (!enabled || model.isDisposed()) {
      return
    }
    timer = setTimeout(() => {
      const args = javaEditorRequest(model, ctx, 'diagnostics')
      pending = args.requestId
      void api
        .edit(args)
        .then(({ diagnostics }) => {
          if (
            disposed ||
            !enabled ||
            model.isDisposed() ||
            pending !== args.requestId ||
            model.getVersionId() !== args.documentVersion
          ) {
            return
          }
          pending = undefined
          const s = monaco.MarkerSeverity
          const severity = [s.Info, s.Error, s.Warning, s.Info, s.Hint]
          monaco.editor.setModelMarkers(
            model,
            owner,
            (diagnostics ?? []).map((d) => ({
              ...range(d.range),
              message: d.message,
              severity: severity[d.severity ?? 1] ?? s.Error,
              source: 'Java'
            }))
          )
        })
        .catch(() => {})
    }, 330)
  }
  const changed = (): void => {
    const view = state.read()
    const next = view.config.mode === 'java' && view.authorized && !view.loading
    if (next === enabled) {
      return
    }
    enabled = next
    schedule()
  }
  const unsub = state.subscribe(changed)
  const content = model.onDidChangeContent(schedule)
  changed()
  return () => {
    disposed = true
    clear()
    unsub()
    content.dispose()
    if (enabled && !model.isDisposed()) {
      void api.edit(javaEditorRequest(model, ctx, 'close')).catch(() => {})
    }
  }
}

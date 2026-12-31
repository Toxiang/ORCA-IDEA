import { bindSpring } from './spring-markers'
import { bindJavaEdits } from './java-edit-preview'
import { toast } from 'sonner'
import { translate as t } from '@/i18n/i18n'
import type * as Monaco from 'monaco-editor'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import { useAppStore } from '@/store'
import { javaRunState } from '../../java-workspace/use-java-run'
import { buildJavaBreakpointDecorations } from './java-breakpoint-decorations'
import { javaWorkspace } from '../../java-workspace/workspace-state'
import { resolveModelNavContext } from './monaco-navigation-context'
import { isJavaSemanticContext } from './java-semantic-query'

import { testAtCursor } from './java-test-target'
import { buildJavaCoverageDecorations } from './java-coverage-decorations'
export function bindJavaBreakpoints(
  monaco: typeof Monaco,
  editor: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel
): () => void {
  const ctx = resolveModelNavContext(model)
  if (!isJavaSemanticContext(ctx)) {
    return () => {}
  }
  const store = useAppStore.getState()
  if (store.activeWorkspaceExecutionHostId && store.activeWorkspaceExecutionHostId !== 'local') {
    return () => {}
  }
  const worktree = store.getKnownWorktreeById(ctx.worktreeId, 'local')
  const projectRoot = workspaceFileRoot(worktree) ?? ctx.worktreePath
  const relativePath =
    relativePathInsideRoot(projectRoot, ctx.filePath)?.replaceAll('\\', '/') ?? ''
  if (!/(?:^|\/)src\/(?:main|test)\/java\/.+\.java$/.test(relativePath)) {
    return () => {}
  }
  const java = javaWorkspace(ctx.worktreeId, projectRoot)
  const run = javaRunState(ctx.worktreeId, projectRoot)
  const decorations = editor.createDecorationsCollection()
  const coverageDecorations = editor.createDecorationsCollection()
  const anchors = editor.createDecorationsCollection()
  let tracked = run.read().breakpoints.slice(0, 0)
  let previous: typeof tracked | undefined
  const original = {
    glyphMargin: editor.getOption(monaco.editor.EditorOption.glyphMargin),
    selectOnLineNumbers: editor.getOption(monaco.editor.EditorOption.selectOnLineNumbers)
  }
  const root = editor.getDomNode()
  let shortcut: Monaco.IDisposable | undefined
  let enabled = false
  function toggle(line: number): void {
    if (enabled && !model.isDisposed() && editor.getModel() === model) {
      run.read().toggle(relativePath, line)
    }
  }
  function refresh(): void {
    const next = java.read().config.mode === 'java'
    if (next !== enabled) {
      enabled = next
      // Monaco starts a whole-line selection before dispatching onMouseDown.
      editor.updateOptions(enabled ? { glyphMargin: true, selectOnLineNumbers: false } : original)
      root?.toggleAttribute('data-orca-java-debug-gutter', enabled)
      shortcut?.dispose()
      shortcut = enabled
        ? editor.addAction({
            id: 'orca.java.toggleBreakpoint',
            label: t('javaRun.breakpoints.title', 'Breakpoints'),
            keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.F8],
            run: () => {
              const position = editor.getPosition()
              if (position) {
                toggle(position.lineNumber)
              }
            }
          })
        : undefined
    }
    if (!enabled || model.isDisposed() || editor.getModel() !== model) {
      decorations.clear()
      coverageDecorations.clear()
      return
    }
    const view = run.read()
    const { breakpoints, session } = view
    if (previous !== breakpoints) {
      previous = breakpoints
      tracked = breakpoints.filter(
        (p) => p.relativePath === relativePath && p.line <= model.getLineCount()
      )
      anchors.set(
        tracked.map((p) => {
          const col = model.getLineFirstNonWhitespaceColumn(p.line) || 1
          return {
            range: new monaco.Range(p.line, col, p.line, model.getLineMaxColumn(p.line)),
            options: {
              stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges
            }
          }
        })
      )
    }
    coverageDecorations.set(
      buildJavaCoverageDecorations(monaco, model, relativePath, session?.coverage)
    )
    decorations.set(buildJavaBreakpointDecorations(monaco, model, relativePath, view))
  }
  function expression(position: Monaco.IPosition) {
    const selection = editor.getSelection()
    if (selection && !selection.isEmpty() && selection.containsPosition(position)) {
      return model.getValueInRange(selection).trim()
    }
    const word = model.getWordAtPosition(position)
    if (!word || /^(return|int|public|static|void|if|class|private|final|new)$/.test(word.word)) {
      return ''
    }
    const prefix = model.getLineContent(position.lineNumber).slice(0, word.endColumn - 1)
    return /[\p{L}_$][\p{L}\p{N}_$]*(?:\.[\p{L}_$][\p{L}\p{N}_$]*)*$/u.exec(prefix)?.[0] ?? ''
  }
  const hover = monaco.languages.registerHoverProvider('java', {
    async provideHover(target, pos, token) {
      if (target !== model || !enabled || run.read().session?.status !== 'paused') {
        return null
      }
      const text = expression(pos)
      if (!text || text.length > 1024) {
        return null
      }
      const value = await run
        .read()
        .evaluate(text)
        .catch(() => null)
      if (!value || token.isCancellationRequested) {
        return null
      }
      return { contents: [{ value: `~~~java\n${text} = ${value.value}\n~~~` }] }
    }
  })
  const actions: Monaco.IDisposable[] = bindJavaEdits(monaco, editor, model)
  actions.push(bindSpring(monaco, editor, model, java))
  const testPath = /^(.*)src\/test\/java\/(.+)\.java$/.exec(relativePath)
  if (testPath) {
    for (const debug of [false, true]) {
      actions.push(
        editor.addAction({
          id: debug ? 'orca.javaDebugJUnit' : 'orca.javaRunJUnit',
          label: debug
            ? t('javaRun.tools.debugTest', 'Debug JUnit at cursor')
            : t('javaRun.tools.runTest', 'Run JUnit at cursor'),
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 2,
          run: async () => {
            if (!enabled) {
              return
            }
            const cursor = editor.getPosition()
            if (!cursor) {
              return
            }
            const method = await testAtCursor(
              model.getValue(),
              cursor.lineNumber,
              cursor.column
            ).catch((e) => {
              toast.error(String(e))
              return null
            })
            if (method === null || model.isDisposed()) {
              return
            }
            const selector = `${testPath[2].replaceAll('/', '.')}${method ? `#${method}` : ''}`
            await run
              .read()
              .test(`${testPath[1]}pom.xml`, selector, debug)
              .catch((e) => toast.error(String(e)))
          }
        })
      )
    }
  }
  const click = editor.onMouseDown((event) => {
    const { target } = event
    if (
      enabled &&
      event.event.altKey &&
      event.event.leftButton &&
      target.position &&
      target.type === monaco.editor.MouseTargetType.CONTENT_TEXT &&
      run.read().session?.status === 'paused'
    ) {
      const exp = expression(target.position)
      if (exp) {
        event.event.preventDefault()
        void run
          .read()
          .evaluate(exp)
          .then((v) => toast(`${exp} = ${v.value}`))
          .catch((e) => toast.error(String(e)))
      }
      return
    }
    if (
      !enabled ||
      !event.event.leftButton ||
      event.event.altKey ||
      event.event.ctrlKey ||
      event.event.metaKey ||
      event.event.shiftKey ||
      !target.position ||
      (target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN &&
        target.type !== monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS)
    ) {
      return
    }
    event.event.preventDefault()
    toggle(target.position.lineNumber)
  })
  const changes = model.onDidChangeContent(() => {
    queueMicrotask(() => run.read().invalidateCoverage(relativePath))
    if (!enabled || model.isDisposed() || previous !== run.read().breakpoints || !tracked.length) {
      return
    }
    const positions = tracked.map((point, i) => ({
      ...point,
      line: anchors.getRange(i)?.startLineNumber ?? point.line
    }))
    if (positions.some((p, i) => p.line !== tracked[i].line)) {
      const unique = new Map(positions.map((p) => [p.line, p]))
      run.read().relocate(relativePath, [...unique.values()])
    }
  })
  const unsubscribe = run.subscribe(refresh)
  const mode = java.subscribe(refresh)
  refresh()
  return () => {
    changes.dispose()
    shortcut?.dispose()
    root?.removeAttribute('data-orca-java-debug-gutter')
    anchors.clear()
    click.dispose()
    hover.dispose()
    for (const action of actions) {
      action.dispose()
    }
    unsubscribe()
    mode()
    decorations.clear()
    coverageDecorations.clear()
    if (enabled && !model.isDisposed()) {
      editor.updateOptions(original)
    }
  }
}

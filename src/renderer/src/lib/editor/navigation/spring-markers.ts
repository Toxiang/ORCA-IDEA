import type * as Monaco from 'monaco-editor'
import type { javaWorkspace } from '../../java-workspace/workspace-state'
import { translate as t } from '@/i18n/i18n'
import { startJavaClickDefinitionNavigation } from './java-click-navigation-controller'
import './spring-markers.css'

export function bindSpring(
  monaco: typeof Monaco,
  editor: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel,
  state: ReturnType<typeof javaWorkspace>
) {
  const label = t('javaRun.tools.springNavigate', 'Spring · Find injection, property or endpoint')
  const marks = editor.createDecorationsCollection()
  const lines = new Set<number>()
  let action: Monaco.IDisposable | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function navigate(position: Monaco.IPosition | null) {
    if (position && state.read().config.mode === 'java' && editor.getModel() === model) {
      startJavaClickDefinitionNavigation({ model, editor, position, spring: true })
    }
  }
  function redraw() {
    lines.clear()
    if (
      !action ||
      model.isDisposed() ||
      editor.getModel() !== model ||
      model.getValueLength() > 1024 * 1024
    ) {
      marks.clear()
      return
    }
    const matches = model.findMatches(
      '@(Bean|Autowired|Qualifier|Inject|Resource|Value|Service|Repository|Component|(?:Request|Get|Post|Put|Patch|Delete)Mapping)\\b',
      false,
      true,
      true,
      null,
      false,
      600
    )
    marks.set(
      matches
        .filter(({ range }) => {
          if (
            lines.has(range.startLineNumber) ||
            /^\s*(?:\/\/|\/\*|\*)/.test(model.getLineContent(range.startLineNumber))
          ) {
            return false
          }
          lines.add(range.startLineNumber)
          return true
        })
        .map(({ range }) => ({
          range,
          options: { linesDecorationsClassName: 'orca-spring-jump', linesDecorationsTooltip: label }
        }))
    )
  }
  function sync() {
    const enabled = state.read().config.mode === 'java'
    if (enabled === !!action) {
      return
    }
    action?.dispose()
    action = enabled
      ? editor.addAction({
          id: 'orca.springNavigate',
          label,
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 1.9,
          run: () => navigate(editor.getPosition())
        })
      : undefined
    redraw()
  }
  const change = model.onDidChangeContent(() => {
    clearTimeout(timer)
    if (action) {
      timer = setTimeout(redraw, 240)
    }
  })
  const mouse = editor.onMouseDown(({ target, event }) => {
    if (
      event.leftButton &&
      target.position &&
      lines.has(target.position.lineNumber) &&
      target.type === monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS
    ) {
      event.preventDefault()
      navigate({
        lineNumber: target.position.lineNumber,
        column: model.getLineFirstNonWhitespaceColumn(target.position.lineNumber) || 1
      })
    }
  })
  const unsubscribe = state.subscribe(sync)
  sync()
  return {
    dispose() {
      clearTimeout(timer)
      action?.dispose()
      mouse.dispose()
      change.dispose()
      unsubscribe()
      marks.clear()
    }
  }
}

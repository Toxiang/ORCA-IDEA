import type * as Monaco from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import { getJavaNavigationStatusSnapshot } from './java-navigation-status'
import {
  clearJavaNavigationHint,
  setJavaNavigationHint,
  type JavaClickNavigationMode
} from './java-click-navigation-store'

const HINT_DURATION_MS = 4200

export function scheduleJavaNavigationProgress(
  editor: Monaco.editor.IStandaloneCodeEditor,
  mode: JavaClickNavigationMode,
  anchor: Parameters<typeof showJavaNavigationHint>[0]['anchor'],
  token: Monaco.CancellationToken
) {
  let shown = false
  const timer = setTimeout(() => {
    const state = getJavaNavigationStatusSnapshot().status?.state
    const indexing = !state || state === 'idle' || state === 'starting' || state === 'importing'
    const message = indexing
      ? translate('components.javaNavigation.waitIndex', '正在建立 Java 索引…  Esc 取消')
      : translate('components.javaNavigation.waitSearch', '正在查找…  Esc 取消')
    shown = true
    hintEditor = editor
    setJavaNavigationHint({ mode, anchor, message })
  }, 300)
  const finish = () => {
    clearTimeout(timer)
    if (shown && hintEditor === editor) {
      clearJavaNavigationHintState()
    }
    shown = false
  }
  const sub = token.onCancellationRequested(finish)
  return () => {
    sub.dispose()
    finish()
  }
}

let hintEditor: Monaco.editor.IStandaloneCodeEditor | null = null
let hintTimer: ReturnType<typeof setTimeout> | undefined

export function clearJavaNavigationHintState(): void {
  if (hintTimer !== undefined) {
    clearTimeout(hintTimer)
    hintTimer = undefined
  }
  hintEditor = null
  clearJavaNavigationHint()
}

export function dismissJavaNavigationHintForEditor(
  editorInstance: Monaco.editor.IStandaloneCodeEditor
): boolean {
  if (hintEditor !== editorInstance) {
    return false
  }
  clearJavaNavigationHintState()
  return true
}

export function showJavaNavigationHint(input: {
  editor: Monaco.editor.IStandaloneCodeEditor
  mode: JavaClickNavigationMode
  symbolName: string
  message: string
  anchor: { left: number; top: number; right: number; bottom: number }
}): void {
  clearJavaNavigationHintState()
  hintEditor = input.editor
  setJavaNavigationHint({
    mode: input.mode,
    symbolName: input.symbolName,
    message: input.message,
    anchor: input.anchor
  })
  hintTimer = setTimeout(() => {
    hintTimer = undefined
    if (hintEditor === input.editor) {
      hintEditor = null
      clearJavaNavigationHint()
    }
  }, HINT_DURATION_MS)
}

import * as Monaco from 'monaco-editor'
import { resolveModelNavContext } from '@/lib/editor/navigation/monaco-navigation-context'
import {
  cancelJavaClickNavigationForEditor,
  dismissJavaNavigationForEditor,
  startJavaClickDefinitionNavigation,
  startJavaImplementationNavigation,
  startJavaUsagesNavigation
} from '@/lib/editor/navigation/java-click-navigation-controller'

type ModifierKey = 'ctrlKey' | 'metaKey' | 'altKey'

type ClickGesture = {
  model: Monaco.editor.ITextModel
  modelVersion: number
  position: Monaco.IPosition
  word: Monaco.editor.IWordAtPosition
  downX: number
  downY: number
  moved: boolean
  cleanup: () => void
}

const CLICK_MOVE_TOLERANCE_PX = 4
const IGNORED_KEY_TARGET_SELECTOR =
  'input:not(.inputarea), textarea:not(.inputarea), [contenteditable="true"], .find-widget, .rename-box, .suggest-widget, .monaco-hover, .zone-widget, [role="dialog"], [role="menu"]'

type NavigationShortcut = 'definition' | 'implementation' | 'usages'

function isMacPlatform(): boolean {
  return navigator.userAgent.includes('Mac')
}

function isKeyB(event: KeyboardEvent): boolean {
  return event.code === 'KeyB' || event.key.toLowerCase() === 'b'
}

function isFunctionKey(event: KeyboardEvent, key: 'F7' | 'F12'): boolean {
  return event.key === key || event.code === key
}

function navigationShortcutFor(event: KeyboardEvent): NavigationShortcut | null {
  if (event.isComposing || event.defaultPrevented) {
    return null
  }
  const primary = isMacPlatform() ? event.metaKey : event.ctrlKey
  const secondaryPrimary = isMacPlatform() ? event.ctrlKey : event.metaKey
  if (secondaryPrimary) {
    return null
  }
  if (primary && event.altKey && !event.shiftKey && isKeyB(event)) {
    return event.getModifierState?.('AltGraph') ? null : 'implementation'
  }
  if (primary && !event.altKey && !event.shiftKey && isKeyB(event)) {
    return 'definition'
  }
  if (!primary && !event.altKey && !event.shiftKey && isFunctionKey(event, 'F12')) {
    return 'definition'
  }
  if (event.altKey && !event.shiftKey && isFunctionKey(event, 'F7')) {
    return 'usages'
  }
  if (event.shiftKey && !primary && !event.altKey && isFunctionKey(event, 'F12')) {
    return 'usages'
  }
  return null
}

function isIgnoredKeyTarget(target: EventTarget | null): boolean {
  const element =
    target instanceof Element ? target : target instanceof Node ? target.parentElement : null
  if (!element || element.classList.contains('inputarea')) {
    return false
  }
  return Boolean(element.closest(IGNORED_KEY_TARGET_SELECTOR))
}

function modifierKeys(editorInstance: Monaco.editor.IStandaloneCodeEditor): {
  trigger: ModifierKey
  side: ModifierKey
} {
  const isMac = navigator.userAgent.includes('Mac')
  const multiCursor = editorInstance.getRawOptions().multiCursorModifier ?? 'alt'
  if (multiCursor === 'ctrlCmd') {
    return { trigger: 'altKey', side: isMac ? 'metaKey' : 'ctrlKey' }
  }
  return { trigger: isMac ? 'metaKey' : 'ctrlKey', side: 'altKey' }
}

function matchesTrigger(
  event: MouseEvent,
  editorInstance: Monaco.editor.IStandaloneCodeEditor
): boolean {
  const { trigger, side } = modifierKeys(editorInstance)
  if (!event[trigger] || event[side] || event.shiftKey) {
    return false
  }
  if (trigger === 'altKey') {
    return !event.ctrlKey && !event.metaKey
  }
  return trigger === 'ctrlKey' ? !event.metaKey : !event.ctrlKey
}

function isEligibleModel(model: Monaco.editor.ITextModel): boolean {
  if (model.isDisposed() || model.getLanguageId() !== 'java') {
    return false
  }
  return resolveModelNavContext(model)?.mode !== 'diff'
}

function contentSymbolAt(
  editorInstance: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel,
  clientX: number,
  clientY: number
): { position: Monaco.IPosition; word: Monaco.editor.IWordAtPosition } | null {
  const target = editorInstance.getTargetAtClientPoint(clientX, clientY)
  if (!target || target.type !== Monaco.editor.MouseTargetType.CONTENT_TEXT || !target.position) {
    return null
  }
  const word = model.getWordAtPosition(target.position)
  if (!word?.word) {
    return null
  }
  return { position: target.position, word }
}

function isSameSymbol(
  target: { position: Monaco.IPosition; word: Monaco.editor.IWordAtPosition },
  gesture: ClickGesture
): boolean {
  return (
    target.position.lineNumber === gesture.position.lineNumber &&
    target.word.word === gesture.word.word &&
    target.word.startColumn === gesture.word.startColumn &&
    target.word.endColumn === gesture.word.endColumn
  )
}

export function installMonacoJavaClickNavigation(params: {
  editorInstance: Monaco.editor.IStandaloneCodeEditor
  captureNode: HTMLElement
}): () => void {
  const { editorInstance, captureNode } = params
  const editorDomNode = editorInstance.getDomNode() ?? editorInstance.getContainerDomNode()
  let gesture: ClickGesture | null = null

  const finishGesture = (): ClickGesture | null => {
    const current = gesture
    if (!current) {
      return null
    }
    gesture = null
    current.cleanup()
    return current
  }

  const onGestureMouseMove = (event: MouseEvent): void => {
    const current = gesture
    if (!current) {
      return
    }
    if (
      Math.hypot(event.clientX - current.downX, event.clientY - current.downY) >
      CLICK_MOVE_TOLERANCE_PX
    ) {
      current.moved = true
    }
  }

  const onGestureBlur = (): void => {
    finishGesture()
  }

  const onGestureMouseUp = (event: MouseEvent): void => {
    const current = gesture
    if (!current || event.button !== 0) {
      return
    }
    const insideEditor = event.target instanceof Node && editorDomNode.contains(event.target)
    const releaseSymbol =
      insideEditor &&
      !current.moved &&
      matchesTrigger(event, editorInstance) &&
      Math.hypot(event.clientX - current.downX, event.clientY - current.downY) <=
        CLICK_MOVE_TOLERANCE_PX
        ? contentSymbolAt(editorInstance, current.model, event.clientX, event.clientY)
        : null
    const completeClick = Boolean(
      releaseSymbol &&
      isSameSymbol(releaseSymbol, current) &&
      editorInstance.getModel() === current.model &&
      !current.model.isDisposed() &&
      current.model.getVersionId() === current.modelVersion &&
      isEligibleModel(current.model)
    )
    finishGesture()
    if (!insideEditor) {
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
    if (!completeClick) {
      return
    }
    startJavaClickDefinitionNavigation({
      editor: editorInstance,
      model: current.model,
      position: current.position,
      clientPoint: { x: current.downX, y: current.downY }
    })
  }

  const onMouseDown = (event: MouseEvent): void => {
    if (gesture) {
      finishGesture()
    }
    if (event.button !== 0 || event.detail > 1) {
      return
    }
    if (!matchesTrigger(event, editorInstance)) {
      return
    }
    const model = editorInstance.getModel()
    if (!model || !isEligibleModel(model)) {
      return
    }
    const target = contentSymbolAt(editorInstance, model, event.clientX, event.clientY)
    if (!target) {
      return
    }
    const current: ClickGesture = {
      model,
      modelVersion: model.getVersionId(),
      position: target.position,
      word: target.word,
      downX: event.clientX,
      downY: event.clientY,
      moved: false,
      cleanup: () => {}
    }
    current.cleanup = () => {
      window.removeEventListener('mousemove', onGestureMouseMove, true)
      window.removeEventListener('mouseup', onGestureMouseUp, true)
      window.removeEventListener('blur', onGestureBlur)
    }
    gesture = current
    window.addEventListener('mousemove', onGestureMouseMove, true)
    window.addEventListener('mouseup', onGestureMouseUp, true)
    window.addEventListener('blur', onGestureBlur)
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
  }

  captureNode.addEventListener('mousedown', onMouseDown, true)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.isComposing || isIgnoredKeyTarget(event.target)) {
      return
    }
    const onlyEscape =
      event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    if (onlyEscape && dismissJavaNavigationForEditor(editorInstance)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      event.stopPropagation()
      return
    }
    const shortcut = navigationShortcutFor(event)
    if (!shortcut) {
      return
    }
    const model = editorInstance.getModel()
    if (!model || !isEligibleModel(model)) {
      return
    }
    const position =
      editorInstance.getPosition() ?? editorInstance.getSelection()?.getStartPosition()
    if (!position) {
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
    if (event.repeat) {
      return
    }
    if (shortcut === 'usages') {
      startJavaUsagesNavigation({ editor: editorInstance, model, position })
    } else if (shortcut === 'implementation') {
      startJavaImplementationNavigation({ editor: editorInstance, model, position })
    } else {
      startJavaClickDefinitionNavigation({ editor: editorInstance, model, position })
    }
  }
  captureNode.addEventListener('keydown', onKeyDown, true)
  const modelSub = editorInstance.onDidChangeModel(() => {
    finishGesture()
    cancelJavaClickNavigationForEditor(editorInstance)
  })
  const contentSub = editorInstance.onDidChangeModelContent(() => {
    finishGesture()
    cancelJavaClickNavigationForEditor(editorInstance)
  })
  const selectionSub = editorInstance.onDidChangeCursorSelection(() => {
    dismissJavaNavigationForEditor(editorInstance)
  })

  return () => {
    finishGesture()
    captureNode.removeEventListener('mousedown', onMouseDown, true)
    captureNode.removeEventListener('keydown', onKeyDown, true)
    modelSub.dispose()
    contentSub.dispose()
    selectionSub.dispose()
    cancelJavaClickNavigationForEditor(editorInstance)
  }
}

import type * as Monaco from 'monaco-editor'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { resolveModelNavContext } from './monaco-navigation-context'
import { navigateToJavaDefinitionTarget } from './java-definition-navigation'
import {
  clearJavaClickNavigationMenu,
  setJavaClickNavigationDismissHandler,
  type JavaClickNavigationCandidate,
  type JavaClickNavigationMode
} from './java-click-navigation-store'
import { createCancellationToken } from './java-click-navigation-token'
import { loadUsageDeclarations } from './java-code-vision-symbols'
import {
  captureJavaNavigationOriginContext,
  computeJavaNavigationAnchor,
  javaNavigationContextMatches,
  type JavaNavigationOriginContext
} from './java-navigation-anchor'
import {
  clearJavaNavigationHintState,
  scheduleJavaNavigationProgress,
  dismissJavaNavigationHintForEditor,
  showJavaNavigationHint
} from './java-navigation-hint-controller'
import {
  showJavaNavigationMenu,
  type JavaNavigationMenuState
} from './java-navigation-menu-controller'
import {
  javaNavigationHintText,
  resolveJavaNavigation,
  type JavaNavigationResolution
} from './java-navigation-outcome'

type ActiveRequest = {
  generation: number
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  documentVersion: number
  originContext: JavaNavigationOriginContext | null
  cancel: () => void
  token: Monaco.CancellationToken
}

let generation = 0
let activeRequest: ActiveRequest | null = null
let activeMenu: JavaNavigationMenuState | null = null
let sourceEditor: Monaco.editor.IStandaloneCodeEditor | null = null
let storeWatcher: (() => void) | undefined

function ensureStoreWatcher(): void {
  storeWatcher ??= subscribeAppStoreKeys(
    ['activeWorktreeId', 'activeFileId'],
    cancelActiveJavaClickNavigation
  )
}

function isFresh(active: ActiveRequest | JavaNavigationMenuState): boolean {
  if (active.generation !== generation || active.model.isDisposed()) {
    return false
  }
  if (active.editor.getModel() !== active.model) {
    return false
  }
  if (active.model.getVersionId() !== active.documentVersion) {
    return false
  }
  const current = resolveModelNavContext(active.model)
  if (current?.mode === 'diff') {
    return false
  }
  return javaNavigationContextMatches(active.originContext, current)
}

function cancelActiveJavaClickNavigation(): void {
  generation += 1
  activeRequest?.cancel()
  activeRequest = null
  activeMenu = null
  clearJavaNavigationHintState()
  clearJavaClickNavigationMenu()
}

export function cancelJavaClickNavigationForEditor(
  editorInstance: Monaco.editor.IStandaloneCodeEditor
): void {
  if (sourceEditor === editorInstance) {
    sourceEditor = null
  }
  if (activeRequest?.editor === editorInstance || activeMenu?.editor === editorInstance) {
    cancelActiveJavaClickNavigation()
  } else {
    dismissJavaNavigationHintForEditor(editorInstance)
  }
}

function startJavaNavigation(input: {
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  mode: JavaClickNavigationMode
  spring?: boolean
  clientPoint?: { x: number; y: number }
  focusAtPosition?: boolean
}): boolean {
  const { editor, model, position, mode } = input
  if (model.isDisposed() || model.getLanguageId() !== 'java' || editor.getModel() !== model) {
    return false
  }
  const ctx = resolveModelNavContext(model)
  if (ctx?.mode === 'diff') {
    return false
  }
  const word =
    model.getWordAtPosition(position) ??
    (input.spring
      ? { word: 'Spring', startColumn: position.column, endColumn: position.column + 1 }
      : null)
  if (!word?.word) {
    return false
  }
  cancelActiveJavaClickNavigation()
  generation += 1
  const requestGeneration = generation
  const tokenSource = createCancellationToken()
  const request: ActiveRequest = {
    generation: requestGeneration,
    editor,
    model,
    documentVersion: model.getVersionId(),
    originContext: captureJavaNavigationOriginContext(ctx),
    cancel: tokenSource.cancel,
    token: tokenSource.token
  }
  sourceEditor = editor
  ensureStoreWatcher()
  if (input.focusAtPosition) {
    try {
      editor.setPosition(position)
      editor.focus()
    } catch {
      // Editor disposal during the click leaves no focusable target.
    }
  }
  const anchor = computeJavaNavigationAnchor(editor, position, word, input.clientPoint)
  activeRequest = request
  if (mode === 'usages') {
    void loadUsageDeclarations(model)
  }
  const finish = scheduleJavaNavigationProgress(editor, mode, anchor, tokenSource.token)
  let effectiveMode = mode
  const showEmpty = (unavailable: boolean, message?: string): void => {
    activeRequest = null
    activeMenu = null
    clearJavaClickNavigationMenu()
    showJavaNavigationHint({
      editor,
      mode: effectiveMode,
      symbolName: word.word,
      message: message ?? javaNavigationHintText(effectiveMode, unavailable),
      anchor
    })
  }
  void (async () => {
    try {
      const outcome = await resolveJavaNavigation({
        mode,
        spring: input.spring,
        model,
        position,
        token: tokenSource.token,
        word
      })
      finish()
      effectiveMode = outcome.mode
      const resolved: JavaNavigationResolution = outcome.resolution
      if (requestGeneration !== generation) {
        return
      }
      if (tokenSource.token.isCancellationRequested || resolved.kind === 'cancelled') {
        cancelActiveJavaClickNavigation()
        return
      }
      if (!isFresh(request)) {
        if (requestGeneration === generation) {
          cancelActiveJavaClickNavigation()
        }
        return
      }
      if (resolved.kind === 'unavailable') {
        showEmpty(true, resolved.message)
        return
      }
      if (resolved.targets.length === 0) {
        showEmpty(false)
        return
      }
      if (mode !== 'usages' && resolved.source === 'semantic' && resolved.targets.length === 1) {
        activeRequest = null
        if (!navigateToJavaDefinitionTarget(editor, resolved.ctx, resolved.targets[0]!)) {
          showEmpty(false)
        }
        return
      }
      showJavaNavigationMenu({
        position,
        generation: requestGeneration,
        editor,
        model,
        documentVersion: request.documentVersion,
        originContext: request.originContext,
        ctx: resolved.ctx,
        mode: effectiveMode,
        source: resolved.source,
        sourceLabel: resolved.sourceLabel,
        symbolName: word.word,
        targets: resolved.targets,
        anchor: computeJavaNavigationAnchor(editor, position, word, input.clientPoint),
        token: tokenSource.token,
        isCurrent: () =>
          requestGeneration === generation && !tokenSource.token.isCancellationRequested,
        isFresh: (menu) => isFresh(menu),
        getMenu: () => activeMenu,
        setMenu: (menu) => {
          activeMenu = menu
        },
        onCancelled: cancelActiveJavaClickNavigation
      })
    } catch {
      finish()
      if (requestGeneration !== generation) {
        return
      }
      if (tokenSource.token.isCancellationRequested) {
        cancelActiveJavaClickNavigation()
        return
      }
      showEmpty(true)
    }
  })()
  return true
}

export function startJavaClickDefinitionNavigation(input: {
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  spring?: boolean
  clientPoint?: { x: number; y: number }
}): boolean {
  return startJavaNavigation({ ...input, mode: 'definition', focusAtPosition: true })
}

export function startJavaImplementationNavigation(input: {
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
}): boolean {
  return startJavaNavigation({ ...input, mode: 'implementation' })
}

export function startJavaUsagesNavigation(input: {
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
}): boolean {
  return startJavaNavigation({ ...input, mode: 'usages' })
}

export function selectJavaClickNavigationCandidate(index: number): void {
  const menu = activeMenu
  const candidate: JavaClickNavigationCandidate | undefined = menu?.candidates[index]
  if (!menu || !candidate) {
    return
  }
  const fresh = isFresh(menu)
  generation += 1
  activeRequest?.cancel()
  activeRequest = null
  activeMenu = null
  clearJavaNavigationHintState()
  clearJavaClickNavigationMenu()
  if (!fresh) {
    return
  }
  navigateToJavaDefinitionTarget(menu.editor, menu.ctx, candidate)
}

export function focusJavaClickNavigationSourceEditor(): void {
  try {
    if (sourceEditor && sourceEditor.getModel()) {
      sourceEditor.focus()
    }
  } catch {
    // The source editor was disposed while the menu was open.
  }
}

export function dismissJavaNavigationForEditor(editor: Monaco.editor.IStandaloneCodeEditor) {
  if (activeRequest?.editor === editor && !activeMenu) {
    cancelActiveJavaClickNavigation()
    return true
  }
  return dismissJavaNavigationHintForEditor(editor)
}

setJavaClickNavigationDismissHandler(() => {
  cancelActiveJavaClickNavigation()
})

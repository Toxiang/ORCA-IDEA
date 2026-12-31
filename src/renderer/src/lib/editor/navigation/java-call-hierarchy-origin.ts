import * as Monaco from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { resolveModelNavContext } from './monaco-navigation-context'
import { isJavaSemanticContext, javaNavigationSessionKey } from './java-semantic-query'
import { areSameFilePaths } from './same-file-paths'

export type JavaCallHierarchyOriginTracking = {
  decorationId: string | null
  symbolWord: string | null
  symbolColumnOffset: number
}

export type JavaCallHierarchySnapshot = {
  model: Monaco.editor.ITextModel | null
  position: Monaco.IPosition
  sessionKey: string
  worktreeId: string
  worktreePath: string
  runtimeEnvironmentId: string | null
  filePath: string
  relativePath: string
  documentVersion: number
  documentText: string
  tracking: JavaCallHierarchyOriginTracking | null
}

export type JavaCallHierarchyRefreshResult =
  | { kind: 'none' }
  | { kind: 'failure'; messageKey: string; fallbackMessage: string; reason: string }
  | { kind: 'ready'; snapshot: JavaCallHierarchySnapshot }

let origin: JavaCallHierarchySnapshot | null = null

function disposeDecoration(
  model: Monaco.editor.ITextModel | null,
  tracking: JavaCallHierarchyOriginTracking | null
): void {
  if (!model || model.isDisposed() || !tracking?.decorationId) {
    return
  }
  try {
    model.deltaDecorations([tracking.decorationId], [])
  } catch {
    // Model cleanup races disposal; nothing left to release.
  }
}

function discardOrigin(): void {
  if (origin) {
    disposeDecoration(origin.model, origin.tracking)
  }
  origin = null
}

export function clearJavaCallHierarchyOrigin(): void {
  discardOrigin()
}

export function setJavaCallHierarchyOrigin(snapshot: JavaCallHierarchySnapshot): void {
  if (
    origin?.tracking?.decorationId &&
    (origin.model !== snapshot.model ||
      origin.tracking.decorationId !== snapshot.tracking?.decorationId)
  ) {
    disposeDecoration(origin.model, origin.tracking)
  }
  origin = snapshot
}

export function createOriginTracking(
  model: Monaco.editor.ITextModel,
  position: Monaco.IPosition
): JavaCallHierarchyOriginTracking | null {
  const word = model.getWordAtPosition(position)
  let range: Monaco.IRange | null = null
  let symbolWord: string | null = null
  let symbolColumnOffset = 0
  if (word) {
    symbolWord = word.word
    symbolColumnOffset = Math.max(
      0,
      Math.min(position.column - word.startColumn, Math.max(0, word.word.length - 1))
    )
    range = {
      startLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endLineNumber: position.lineNumber,
      endColumn: word.endColumn
    }
  } else {
    const lineMaxColumn = model.getLineMaxColumn(position.lineNumber)
    if (lineMaxColumn > 1) {
      const startColumn = Math.max(1, Math.min(position.column, lineMaxColumn - 1))
      range = {
        startLineNumber: position.lineNumber,
        startColumn,
        endLineNumber: position.lineNumber,
        endColumn: startColumn + 1
      }
    }
  }
  if (!range) {
    return null
  }
  const [decorationId] = model.deltaDecorations(
    [],
    [
      {
        range,
        options: {
          stickiness: Monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges
        }
      }
    ]
  )
  return { decorationId: decorationId ?? null, symbolWord, symbolColumnOffset }
}

function resolveTrackedOriginPosition(
  model: Monaco.editor.ITextModel,
  tracking: JavaCallHierarchyOriginTracking | null
): Monaco.IPosition | null {
  if (!tracking?.decorationId) {
    return null
  }
  const range = model.getDecorationRange(tracking.decorationId)
  if (
    !range ||
    (range.startLineNumber === range.endLineNumber && range.startColumn === range.endColumn)
  ) {
    return null
  }
  if (tracking.symbolWord !== null) {
    const word = model.getWordAtPosition({
      lineNumber: range.startLineNumber,
      column: range.startColumn
    })
    if (!word || word.word !== tracking.symbolWord) {
      return null
    }
    const column = Math.min(word.startColumn + tracking.symbolColumnOffset, word.endColumn - 1)
    return {
      lineNumber: range.startLineNumber,
      column: Math.max(word.startColumn, column)
    }
  }
  return { lineNumber: range.startLineNumber, column: range.startColumn }
}

function isOriginFileStillOpen(snapshot: JavaCallHierarchySnapshot): boolean {
  const openFiles = useAppStore.getState().openFiles
  if (!Array.isArray(openFiles)) {
    return false
  }
  return openFiles.some(
    (file) =>
      file.mode === 'edit' &&
      file.worktreeId === snapshot.worktreeId &&
      areSameFilePaths(file.filePath, snapshot.filePath, snapshot.worktreePath)
  )
}

export function resolveJavaCallHierarchyRefresh(
  currentSessionKey: string | null
): JavaCallHierarchyRefreshResult {
  if (!origin) {
    return { kind: 'none' }
  }
  const originSnapshot = origin
  const originModel = originSnapshot.model
  if (!originModel || originModel.isDisposed() || !isOriginFileStillOpen(originSnapshot)) {
    discardOrigin()
    return {
      kind: 'failure',
      messageKey: 'components.javaCallHierarchy.errors.sourceClosed',
      fallbackMessage: '源文档已关闭或已释放，请重新打开并定位到符号后再运行调用层级。',
      reason: 'source-closed'
    }
  }
  if (currentSessionKey !== null && originSnapshot.sessionKey !== currentSessionKey) {
    discardOrigin()
    return {
      kind: 'failure',
      messageKey: 'components.javaCallHierarchy.errors.contextChanged',
      fallbackMessage: '编辑器上下文已变更，请重新运行调用层级。',
      reason: 'context-changed'
    }
  }
  const ctx = resolveModelNavContext(originModel)
  if (
    isJavaSemanticContext(ctx) &&
    (javaNavigationSessionKey(ctx) !== originSnapshot.sessionKey ||
      ctx.worktreeId !== originSnapshot.worktreeId ||
      ctx.worktreePath !== originSnapshot.worktreePath ||
      ctx.filePath !== originSnapshot.filePath)
  ) {
    discardOrigin()
    return {
      kind: 'failure',
      messageKey: 'components.javaCallHierarchy.errors.contextChanged',
      fallbackMessage: '编辑器上下文已变更，请重新运行调用层级。',
      reason: 'context-changed'
    }
  }
  const trackedPosition = resolveTrackedOriginPosition(originModel, originSnapshot.tracking)
  if (!trackedPosition) {
    discardOrigin()
    return {
      kind: 'failure',
      messageKey: 'components.javaCallHierarchy.errors.symbolLost',
      fallbackMessage: '原符号位置已失效（已删除或已改写），请重新定位后运行调用层级。',
      reason: 'symbol-lost'
    }
  }
  return {
    kind: 'ready',
    snapshot: {
      ...originSnapshot,
      model: originModel,
      position: trackedPosition,
      documentVersion: originModel.getVersionId(),
      documentText: originModel.getValue()
    }
  }
}

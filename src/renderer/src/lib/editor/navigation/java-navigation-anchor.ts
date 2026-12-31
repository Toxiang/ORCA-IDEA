import type * as Monaco from 'monaco-editor'
import type { JavaClickNavigationAnchor } from './java-click-navigation-store'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'

export type JavaNavigationOriginContext = {
  worktreeId: string
  worktreePath: string
  filePath: string
  relativePath: string
  runtimeEnvironmentId: string | null
}

export function captureJavaNavigationOriginContext(
  ctx: ResolvedEditorNavContext | null
): JavaNavigationOriginContext | null {
  if (!ctx) {
    return null
  }
  return {
    worktreeId: ctx.worktreeId,
    worktreePath: ctx.worktreePath,
    filePath: ctx.filePath,
    relativePath: ctx.relativePath,
    runtimeEnvironmentId: ctx.runtimeEnvironmentId
  }
}

export function javaNavigationContextMatches(
  origin: JavaNavigationOriginContext | null,
  current: ResolvedEditorNavContext | null
): boolean {
  if (!origin) {
    return current === null
  }
  return (
    current !== null &&
    current.worktreeId === origin.worktreeId &&
    current.worktreePath === origin.worktreePath &&
    current.filePath === origin.filePath &&
    current.relativePath === origin.relativePath &&
    current.runtimeEnvironmentId === origin.runtimeEnvironmentId
  )
}

export function computeJavaNavigationAnchor(
  editorInstance: Monaco.editor.IStandaloneCodeEditor,
  position: Monaco.IPosition,
  word: Monaco.editor.IWordAtPosition,
  clientPoint?: { x: number; y: number }
): JavaClickNavigationAnchor {
  const dom = editorInstance.getDomNode()
  const rect = dom?.getBoundingClientRect()
  const start = editorInstance.getScrolledVisiblePosition({
    lineNumber: position.lineNumber,
    column: Math.min(position.column, word.endColumn)
  })
  const end = editorInstance.getScrolledVisiblePosition({
    lineNumber: position.lineNumber,
    column: word.endColumn
  })
  if (rect && start) {
    const left = rect.left + start.left
    const top = rect.top + start.top
    const width = end ? Math.max(24, end.left - start.left) : Math.max(24, word.word.length * 8)
    return { left, top, right: left + width, bottom: top + start.height }
  }
  const fallback = clientPoint ?? {
    x: (rect?.left ?? 0) + 24,
    y: (rect?.top ?? 0) + 24
  }
  return {
    left: fallback.x,
    top: fallback.y - 16,
    right: fallback.x + 60,
    bottom: fallback.y + 4
  }
}

import type * as Monaco from 'monaco-editor'
import { areSameFilePaths } from './definition-candidate-ranking'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import type { SemanticNavigationTarget } from './java-semantic-query'

/** Whether a definition target is the symbol declaration under the caret itself. */
export function isJavaSelfTarget(input: {
  model: Monaco.editor.ITextModel
  ctx: ResolvedEditorNavContext | null
  position: Monaco.IPosition
  word: Monaco.editor.IWordAtPosition
  target: SemanticNavigationTarget
}): boolean {
  const { model, ctx, position, word, target } = input
  const worktreePath = ctx?.worktreePath
  const currentPath = ctx?.filePath ?? model.uri.path
  const currentRelative = ctx?.relativePath ?? model.uri.path
  const sameFile =
    areSameFilePaths(target.filePath, currentPath, worktreePath) ||
    areSameFilePaths(target.relativePath, currentRelative, worktreePath) ||
    target.relativePath === currentRelative
  if (!sameFile) {
    return false
  }
  const startsBeforeWord =
    target.line < position.lineNumber ||
    (target.line === position.lineNumber && target.column <= word.endColumn)
  const endsAfterWord =
    target.endLine > position.lineNumber ||
    (target.endLine === position.lineNumber && target.endColumn >= word.startColumn)
  return startsBeforeWord && endsAfterWord
}

function hasUnescapedQuote(text: string): boolean {
  let quotes = 0
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '"' && text[i - 1] !== '\\') {
      quotes += 1
    }
  }
  return quotes % 2 === 1
}

function looksLikeJavaTypeExpression(before: string): boolean {
  const tokens = before.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) {
    return false
  }
  if (
    /\b(?:return|new|throw|else|case|do|yield|assert|if|for|while|switch|catch|synchronized|package|import|instanceof|extends|implements|throws)\s*$/.test(
      before
    )
  ) {
    return false
  }
  const last = before.at(-1) ?? ''
  const afterOperator = '=+-*/%?:,&|!.('.includes(last) || last === '['
  return /[A-Za-z0-9_$>\]]$/.test(before) && !afterOperator
}

/**
 * Heuristic declaration-name check for syntax fallback and self-target definition:
 * Ctrl+B / F12 on a declaration must find usages instead of navigating to itself.
 */
export function isJavaDeclarationName(
  model: Monaco.editor.ITextModel,
  position: Monaco.IPosition,
  word: Monaco.editor.IWordAtPosition
): boolean {
  const line = model.getLineContent(position.lineNumber)
  const start = word.startColumn - 1
  const end = word.endColumn - 1
  if (start < 0 || end > line.length || start >= end) {
    return false
  }
  const beforeRaw = line.slice(0, start)
  const afterRaw = line.slice(end)
  const trimmedLine = line.trimStart()
  if (trimmedLine.startsWith('//') || trimmedLine.startsWith('*') || trimmedLine.startsWith('/*')) {
    return false
  }
  const lineComment = line.indexOf('//')
  if (lineComment !== -1 && lineComment < start) {
    return false
  }
  if (hasUnescapedQuote(beforeRaw)) {
    return false
  }
  const before = beforeRaw.trimEnd()
  const after = afterRaw.trimStart()
  if (before.endsWith('.') || before.endsWith('::') || before.endsWith('@')) {
    return false
  }
  if (after.startsWith('.')) {
    return false
  }
  if (/(?:^|[^\w$])(?:class|interface|enum|record|@interface)\s*$/.test(before)) {
    return true
  }
  if (after.startsWith('(')) {
    if (
      /\b(?:new|return|throw|else|case|do|yield|assert|if|for|while|switch|catch|synchronized)\s*$/.test(
        before
      )
    ) {
      return false
    }
    if (before.endsWith('(') || before.endsWith(',') || before.endsWith('=')) {
      return false
    }
    if (before.length === 0) {
      return /^\([^;{}]*\)\s*(?:throws\b[\s\S]*?)?\{/.test(after)
    }
    return true
  }
  const afterFirst = after[0] ?? ''
  if ('=;,)]'.includes(afterFirst) || afterFirst === '[') {
    if (!before || !looksLikeJavaTypeExpression(before)) {
      return false
    }
    return true
  }
  return false
}

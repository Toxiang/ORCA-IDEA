import type * as Monaco from 'monaco-editor'
import { springDefinition } from './spring-navigation'
import { translate } from '@/i18n/i18n'
import type { JavaNavigationStatus } from '../../../../../shared/java-navigation/java-navigation-contract'
import { areSameFilePaths } from './definition-candidate-ranking'
import { sameFilePathLookupKey } from './same-file-paths'
import { openCrossFileDefinition } from './monaco-cross-file-opener'
import { openSameFileNavigationJump } from './monaco-navigation-history-controller'
import { resolveModelNavContext, type PendingCrossFileTarget } from './monaco-navigation-context'
import { getNavigationModelInstanceId } from './monaco-navigation-preview-models'
import { STANDALONE_FILE_HOST, type ResolvedEditorNavContext } from './monaco-navigation-providers'
import { resolveSymbolDefinitions } from './symbol-definition-resolver'
import { isIdentifierAtPosition } from './navigation-worker-client'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import { queryJavaSemanticNavigation, type SemanticNavigationTarget } from './java-semantic-query'
import { reportJavaSemanticOutcome, reportJavaSyntaxFallback } from './java-semantic-links'
import { javaNavigationStateLabel } from './java-navigation-status'

export type JavaDefinitionNavigationResult =
  | { kind: 'cancelled' }
  | { kind: 'unavailable'; message?: string }
  | {
      kind: 'resolved'
      source: 'semantic' | 'syntax'
      sourceLabel: string
      ctx: ResolvedEditorNavContext | null
      targets: SemanticNavigationTarget[]
    }

export function dedupeJavaDefinitionTargets(
  targets: readonly SemanticNavigationTarget[],
  worktreePath?: string
): SemanticNavigationTarget[] {
  const buckets = new Map<string, SemanticNavigationTarget[]>()
  const result: SemanticNavigationTarget[] = []
  for (const target of targets) {
    const key = [
      sameFilePathLookupKey(target.filePath, worktreePath),
      target.line,
      target.column,
      target.endLine,
      target.endColumn
    ].join('\0')
    const bucket = buckets.get(key)
    if (
      bucket?.some((existing) => areSameFilePaths(existing.filePath, target.filePath, worktreePath))
    ) {
      continue
    }
    if (bucket) {
      bucket.push(target)
    } else {
      buckets.set(key, [target])
    }
    result.push(target)
  }
  return result
}

export function javaSyntaxSourceLabel(status?: JavaNavigationStatus | null): string {
  if (status) {
    return translate(
      'components.javaNavigation.clickSourceSyntaxWithState',
      'Java 语法搜索（语义{{state}}）',
      { state: javaNavigationStateLabel(status.state) }
    )
  }
  return translate('components.javaNavigation.clickSourceSyntax', 'Java 语法搜索')
}

async function resolveSyntaxTargets(input: {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
  ctx: ResolvedEditorNavContext | null
}): Promise<SemanticNavigationTarget[] | null> {
  const { model, position, token, ctx } = input
  if (token.isCancellationRequested) {
    return null
  }
  if (model.getValueLength() > MAX_PARSE_BYTES) {
    return []
  }
  const controller = new AbortController()
  const cancelSub = token.onCancellationRequested(() => controller.abort())
  try {
    const word = model.getWordAtPosition(position)
    const version = model.getVersionId()
    const sourceText = model.getValue()
    if (
      !word ||
      !(await isIdentifierAtPosition('java', sourceText, position.lineNumber, position.column))
    ) {
      return []
    }
    if (token.isCancellationRequested || model.isDisposed() || model.getVersionId() !== version) {
      return null
    }
    const filePath = ctx?.filePath ?? model.uri.path
    const relativePath = ctx?.relativePath ?? model.uri.path
    const targets = await resolveSymbolDefinitions(
      {
        worktreePath: ctx?.worktreePath ?? '',
        worktreeId: ctx?.worktreeId,
        runtimeEnvironmentId: ctx?.runtimeEnvironmentId,
        filePath,
        relativePath,
        languageId: model.getLanguageId(),
        sourceText,
        lineText: model.getLineContent(position.lineNumber),
        lineNumber: position.lineNumber,
        column: position.column,
        symbolName: word?.word ?? '',
        modelInstanceId: getNavigationModelInstanceId(model),
        contentVersion: model.getVersionId(),
        signal: controller.signal
      },
      ctx?.host ?? STANDALONE_FILE_HOST
    )
    if (
      token.isCancellationRequested ||
      controller.signal.aborted ||
      model.isDisposed() ||
      model.getVersionId() !== version
    ) {
      return null
    }
    return targets.map((target) => ({
      filePath: target.filePath,
      relativePath: target.relativePath,
      line: target.line,
      column: target.column,
      endLine: target.endLine,
      endColumn: target.endColumn
    }))
  } finally {
    cancelSub.dispose()
  }
}

export async function resolveJavaDefinitionNavigation(input: {
  spring?: boolean
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
}): Promise<JavaDefinitionNavigationResult> {
  const { model, position, token } = input
  const spring = await springDefinition(input)
  if (spring) {
    return spring
  }
  const semanticOutcome = await queryJavaSemanticNavigation({
    model,
    position,
    token,
    kind: 'definition',
    readLibrary: true
  })
  if (semanticOutcome.mode === 'cancelled') {
    return { kind: 'cancelled' }
  }
  if (semanticOutcome.mode === 'semantic') {
    if (semanticOutcome.library) {
      window.dispatchEvent(
        new CustomEvent('orca-java-library', {
          detail: { source: semanticOutcome.library, worktreeId: semanticOutcome.ctx.worktreeId }
        })
      )
      return { kind: 'cancelled' }
    }
    const targets = dedupeJavaDefinitionTargets(
      semanticOutcome.targets,
      semanticOutcome.ctx.worktreePath
    )
    reportJavaSemanticOutcome(semanticOutcome, 'definition')
    return {
      kind: 'resolved',
      source: 'semantic',
      sourceLabel: translate('components.javaNavigation.clickSourceSemantic', 'Java 语义定义'),
      ctx: semanticOutcome.ctx,
      targets
    }
  }
  const fallback = semanticOutcome.mode === 'fallback' ? semanticOutcome : null
  const ctx = fallback?.ctx ?? resolveModelNavContext(model)
  const syntaxTargets = await resolveSyntaxTargets({ model, position, token, ctx })
  if (syntaxTargets === null) {
    return { kind: 'cancelled' }
  }
  const targets = dedupeJavaDefinitionTargets(syntaxTargets, ctx?.worktreePath)
  if (fallback) {
    for (const target of targets) {
      target.uncertain = true
    }
    reportJavaSyntaxFallback(fallback, 'definition', targets.length)
  }
  return {
    kind: 'resolved',
    source: 'syntax',
    sourceLabel: fallback
      ? translate('editorGutter.definitionCandidates', 'Possible definitions (syntax search)')
      : javaSyntaxSourceLabel(),
    ctx,
    targets
  }
}

export function navigateToJavaDefinitionTarget(
  editor: Monaco.editor.IStandaloneCodeEditor,
  ctx: ResolvedEditorNavContext | null,
  target: SemanticNavigationTarget
): boolean {
  const model = editor.getModel()
  if (!model) {
    return false
  }
  const position: Monaco.IPosition = { lineNumber: target.line, column: target.column }
  const sameFile =
    areSameFilePaths(target.filePath, ctx?.filePath ?? model.uri.path, ctx?.worktreePath) ||
    areSameFilePaths(target.relativePath, ctx?.relativePath ?? model.uri.path, ctx?.worktreePath)
  if (sameFile) {
    openSameFileNavigationJump(editor, position)
    return true
  }
  if (!ctx) {
    return false
  }
  const pending: PendingCrossFileTarget = {
    filePath: target.filePath,
    relativePath: target.relativePath,
    worktreeId: ctx.worktreeId,
    runtimeEnvironmentId: ctx.runtimeEnvironmentId,
    line: target.line,
    column: target.column,
    matchLength: target.line === target.endLine ? Math.max(0, target.endColumn - target.column) : 0
  }
  return openCrossFileDefinition(editor, pending, position)
}

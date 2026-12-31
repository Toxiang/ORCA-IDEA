import type * as Monaco from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import { dedupeJavaDefinitionTargets } from './java-definition-navigation'
import { queryJavaSemanticNavigation, type SemanticNavigationTarget } from './java-semantic-query'
import { resolveSymbolReferences } from './symbol-references-resolver'
import { isIdentifierAtPosition } from './navigation-worker-client'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import {
  reportJavaSemanticOutcome,
  reportJavaSemanticUnavailable,
  reportJavaSyntaxFallback
} from './java-semantic-links'

export type JavaUsagesNavigationResult =
  | { kind: 'cancelled' }
  | { kind: 'unavailable' }
  | {
      kind: 'resolved'
      source: 'semantic' | 'syntax'
      sourceLabel: string
      ctx: ResolvedEditorNavContext
      targets: SemanticNavigationTarget[]
    }

export async function resolveJavaUsagesNavigation(input: {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
}): Promise<JavaUsagesNavigationResult> {
  const { model, position, token } = input
  const outcome = await queryJavaSemanticNavigation({
    model,
    position,
    token,
    kind: 'references',
    includeDeclaration: false
  })
  if (outcome.mode === 'cancelled') {
    return { kind: 'cancelled' }
  }
  if (outcome.mode === 'semantic') {
    const targets = dedupeJavaDefinitionTargets(outcome.targets, outcome.ctx.worktreePath)
    reportJavaSemanticOutcome(outcome, 'references')
    return {
      kind: 'resolved',
      source: 'semantic',
      sourceLabel: translate(
        'components.javaNavigation.usagesSourceSemantic',
        'Java references excluding the declaration'
      ),
      ctx: outcome.ctx,
      targets
    }
  }
  if (outcome.mode === 'fallback') {
    const { ctx, status } = outcome
    const word = model.getWordAtPosition(position)?.word
    if (status.authorized && word && model.getValueLength() <= MAX_PARSE_BYTES) {
      const version = model.getVersionId()
      const sourceText = model.getValue()
      const valid = await isIdentifierAtPosition(
        'java',
        sourceText,
        position.lineNumber,
        position.column
      )
      if (token.isCancellationRequested || model.isDisposed() || model.getVersionId() !== version) {
        return { kind: 'cancelled' }
      }
      const controller = new AbortController()
      const sub = token.onCancellationRequested(() => controller.abort())
      try {
        const hits = valid
          ? await resolveSymbolReferences(
              {
                worktreePath: ctx.worktreePath,
                filePath: ctx.filePath,
                relativePath: ctx.relativePath,
                languageId: 'java',
                sourceText,
                symbolName: word,
                includeDeclaration: false,
                signal: controller.signal
              },
              ctx.host
            )
          : []
        if (
          token.isCancellationRequested ||
          model.isDisposed() ||
          model.getVersionId() !== version
        ) {
          return { kind: 'cancelled' }
        }
        const targets = dedupeJavaDefinitionTargets(hits, ctx.worktreePath)
        reportJavaSyntaxFallback(outcome, 'references', targets.length)
        return {
          kind: 'resolved',
          source: 'syntax',
          sourceLabel: translate('editorGutter.usageCandidates', 'Possible usages (syntax search)'),
          ctx,
          targets
        }
      } finally {
        sub.dispose()
      }
    }
    reportJavaSemanticUnavailable(outcome, 'references')
  }
  return { kind: 'unavailable' }
}

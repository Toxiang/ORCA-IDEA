import type * as Monaco from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import { dedupeJavaDefinitionTargets } from './java-definition-navigation'
import { queryJavaSemanticNavigation, type SemanticNavigationTarget } from './java-semantic-query'
import { reportJavaSemanticOutcome, reportJavaSemanticUnavailable } from './java-semantic-links'

export type JavaImplementationNavigationResult =
  | { kind: 'cancelled' }
  | { kind: 'unavailable'; reason?: string }
  | {
      kind: 'resolved'
      source: 'semantic' | 'syntax'
      sourceLabel: string
      ctx: ResolvedEditorNavContext
      targets: SemanticNavigationTarget[]
    }

export async function resolveJavaImplementationNavigation(input: {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
}): Promise<JavaImplementationNavigationResult> {
  const { model, position, token } = input
  const outcome = await queryJavaSemanticNavigation({
    model,
    position,
    token,
    kind: 'implementation'
  })
  if (outcome.mode === 'cancelled') {
    return { kind: 'cancelled' }
  }
  if (outcome.mode === 'semantic') {
    const targets = dedupeJavaDefinitionTargets(outcome.targets, outcome.ctx.worktreePath)
    reportJavaSemanticOutcome(outcome, 'implementation')
    return {
      kind: 'resolved',
      source: 'semantic',
      sourceLabel: translate(
        'components.javaNavigation.implementationSourceSemantic',
        'Java 语义实现'
      ),
      ctx: outcome.ctx,
      targets
    }
  }
  if (outcome.mode === 'fallback') {
    reportJavaSemanticUnavailable(outcome, 'implementation')
    return { kind: 'unavailable', reason: outcome.error ?? outcome.reason }
  }
  return { kind: 'unavailable' }
}

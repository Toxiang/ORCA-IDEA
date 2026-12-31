import type * as Monaco from 'monaco-editor'
import { translate as t } from '@/i18n/i18n'
import { javaWorkspace } from '../../java-workspace/workspace-state'
import { javaRunState } from '../../java-workspace/use-java-run'
import type { MavenModule } from '../../java-workspace/use-java-workspace'
import { resolveModelNavContext } from './monaco-navigation-context'
import { isJavaSemanticContext, javaNavigationSessionArgs } from './java-semantic-query'
import type { JavaDefinitionNavigationResult } from './java-definition-navigation'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

function poms(nodes: MavenModule[]): string[] {
  return nodes.flatMap((m) => [m.pom, ...poms(m.modules)])
}
export async function springDefinition(input: {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  spring?: boolean
  token: Monaco.CancellationToken
}): Promise<JavaDefinitionNavigationResult | null> {
  const { model, position, token } = input
  const row = model.getLineContent(position.lineNumber)
  const offset = position.column - 1
  const special = [
    ...row.matchAll(
      /\$\{[\w.-]+|@Qualifier\s*\(\s*"[^"]+"|@(?:Get|Post|Put|Delete|Patch|Request)Mapping\s*\(\s*"[^"]+"/g
    )
  ].some(
    (m) =>
      m.index + (m[0].startsWith('@') ? m[0].indexOf('"') : 0) <= offset &&
      offset < m.index + m[0].length
  )
  if (!input.spring && !special) {
    return null
  }
  const ctx = resolveModelNavContext(model)
  if (!isJavaSemanticContext(ctx)) {
    return null
  }
  const java = javaWorkspace(ctx.worktreeId, ctx.worktreePath).read()
  if (java.config.mode !== 'java') {
    return null
  }
  const api = window.api.javaNavigation
  const version = model.getVersionId()
  const cancelled = { kind: 'cancelled' } as const
  if (!api || !java.authorized) {
    if (!input.spring) {
      return null
    }
    return {
      kind: 'unavailable',
      message: t('javaRun.tools.springAccess', 'Authorize this local Java project first')
    }
  }
  try {
    const modules = poms(java.model?.roots ?? [])
    if (!modules.length) {
      return {
        kind: 'unavailable',
        message: t('javaRun.tools.springModules', 'Refresh modules in the Maven tool window first')
      }
    }
    const profiles = javaRunState(ctx.worktreeId, ctx.worktreePath).read().config.profiles
    const result = await api.spring({
      ...javaNavigationSessionArgs(ctx),
      id: createNonSecureContextUuid(),
      action: 'navigate',
      relativePath: ctx.relativePath,
      poms: modules,
      text: model.getValue(),
      line: position.lineNumber,
      column: position.column,
      profiles
    })
    if (
      token.isCancellationRequested ||
      model.isDisposed() ||
      model.getVersionId() !== version ||
      javaWorkspace(ctx.worktreeId, ctx.worktreePath).read().config.mode !== 'java'
    ) {
      return cancelled
    }
    if (!result.targets?.length) {
      return {
        kind: 'unavailable',
        message:
          result.output ||
          t('javaRun.tools.springEmpty', 'No matching Spring injection, property or endpoint')
      }
    }
    return {
      kind: 'resolved',
      ctx,
      source: 'semantic',
      sourceLabel: t(
        'javaRun.tools.springCandidates',
        'Spring · Static candidates by module and profile'
      ),
      targets: result.targets.map((r) => ({
        ...r,
        endLine: r.line,
        endColumn: r.column,
        springLabel: r.label
      }))
    }
  } catch (error) {
    if (token.isCancellationRequested) {
      return cancelled
    }
    return {
      kind: 'unavailable',
      message: error instanceof Error ? error.message : String(error)
    }
  }
}

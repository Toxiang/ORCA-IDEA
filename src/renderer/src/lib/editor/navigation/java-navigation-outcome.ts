import type * as Monaco from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import { resolveJavaDefinitionNavigation } from './java-definition-navigation'
import { isJavaDeclarationName, isJavaSelfTarget } from './java-declaration-navigation'
import { resolveJavaImplementationNavigation } from './java-implementation-navigation'
import { resolveJavaUsagesNavigation } from './java-usages-navigation'
import type { SemanticNavigationTarget } from './java-semantic-query'
import type { JavaClickNavigationMode } from './java-click-navigation-store'

export type JavaNavigationResolution =
  | { kind: 'cancelled' }
  | { kind: 'unavailable'; reason?: string; message?: string }
  | {
      kind: 'resolved'
      source: 'semantic' | 'syntax'
      sourceLabel: string
      ctx: ResolvedEditorNavContext | null
      targets: SemanticNavigationTarget[]
    }

export function javaNavigationHintText(
  mode: JavaClickNavigationMode,
  unavailable: boolean
): string {
  if (mode === 'implementation') {
    return unavailable
      ? translate('components.javaNavigation.implementationUnavailable', 'Java 语义实现不可用')
      : translate('components.javaNavigation.noImplementations', '未找到实现')
  }
  if (mode === 'usages') {
    return unavailable
      ? translate('components.javaNavigation.usagesUnavailable', 'Java 语义用法不可用')
      : translate('components.javaNavigation.noUsages', '未找到用法')
  }
  return unavailable
    ? translate('components.javaNavigation.definitionUnavailable', '无法找到要跳转到的声明')
    : translate('components.javaNavigation.noDeclaration', '未找到要跳转到的声明')
}

async function resolveForMode(
  mode: JavaClickNavigationMode,
  input: {
    spring?: boolean
    model: Monaco.editor.ITextModel
    position: Monaco.IPosition
    token: Monaco.CancellationToken
  }
): Promise<JavaNavigationResolution> {
  if (mode === 'usages') {
    return resolveJavaUsagesNavigation({
      model: input.model,
      position: input.position,
      token: input.token
    })
  }
  if (mode === 'implementation') {
    return resolveJavaImplementationNavigation({
      model: input.model,
      position: input.position,
      token: input.token
    })
  }
  return resolveJavaDefinitionNavigation(input)
}

/** Resolves a trigger; Ctrl+B/F12 on a declaration switches to usages like IDEA. */
export async function resolveJavaNavigation(input: {
  mode: JavaClickNavigationMode
  spring?: boolean
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
  word: Monaco.editor.IWordAtPosition
}): Promise<{ mode: JavaClickNavigationMode; resolution: JavaNavigationResolution }> {
  const resolution = await resolveForMode(input.mode, input)
  if (
    input.mode !== 'definition' ||
    resolution.kind !== 'resolved' ||
    input.token.isCancellationRequested
  ) {
    return { mode: input.mode, resolution }
  }
  const { ctx, targets } = resolution
  const isDeclaration =
    targets.some((target) =>
      isJavaSelfTarget({
        model: input.model,
        ctx,
        position: input.position,
        word: input.word,
        target
      })
    ) ||
    (targets.length === 0 && isJavaDeclarationName(input.model, input.position, input.word))
  if (!isDeclaration) {
    return { mode: input.mode, resolution }
  }
  return { mode: 'usages', resolution: await resolveForMode('usages', input) }
}

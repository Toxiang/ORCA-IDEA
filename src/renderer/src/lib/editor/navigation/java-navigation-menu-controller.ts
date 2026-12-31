import type * as Monaco from 'monaco-editor'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import type { JavaNavigationOriginContext } from './java-navigation-anchor'
import {
  applyJavaNavigationPreviewUpdates,
  buildJavaClickCandidates,
  hydrateJavaClickCandidatePreviews
} from './java-navigation-candidates'
import type { SemanticNavigationTarget } from './java-semantic-query'
import { usageDeclarationAt } from './java-code-vision-symbols'
import {
  setJavaClickNavigationMenu,
  type JavaClickNavigationAnchor,
  type JavaClickNavigationCandidate,
  type JavaClickNavigationMode
} from './java-click-navigation-store'

export type JavaNavigationMenuState = {
  generation: number
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  documentVersion: number
  originContext: JavaNavigationOriginContext | null
  ctx: ResolvedEditorNavContext | null
  candidates: JavaClickNavigationCandidate[]
}

export function showJavaNavigationMenu(input: {
  position: Monaco.IPosition
  generation: number
  editor: Monaco.editor.IStandaloneCodeEditor
  model: Monaco.editor.ITextModel
  documentVersion: number
  originContext: JavaNavigationOriginContext | null
  ctx: ResolvedEditorNavContext | null
  mode: JavaClickNavigationMode
  source: 'semantic' | 'syntax'
  sourceLabel: string
  symbolName: string
  targets: SemanticNavigationTarget[]
  anchor: JavaClickNavigationAnchor
  token: Monaco.CancellationToken
  isCurrent: () => boolean
  isFresh: (menu: JavaNavigationMenuState) => boolean
  getMenu: () => JavaNavigationMenuState | null
  setMenu: (menu: JavaNavigationMenuState) => void
  onCancelled: () => void
}): void {
  const candidates = buildJavaClickCandidates({
    model: input.model,
    ctx: input.ctx,
    targets: input.targets,
    symbolName: input.symbolName,
    token: input.token
  })
  if (input.token.isCancellationRequested || !input.isCurrent()) {
    if (input.isCurrent()) {
      input.onCancelled()
    }
    return
  }
  const state: JavaNavigationMenuState = {
    generation: input.generation,
    editor: input.editor,
    model: input.model,
    documentVersion: input.documentVersion,
    originContext: input.originContext,
    ctx: input.ctx,
    candidates
  }
  input.setMenu(state)
  const baseMenu = {
    mode: input.mode,
    originPath: input.ctx?.relativePath,
    declaration:
      input.mode === 'usages' ? usageDeclarationAt(input.model, input.position) : undefined,
    symbolName: input.symbolName,
    worktreePath: input.ctx?.worktreePath ?? null,
    source: input.source,
    sourceLabel: input.sourceLabel,
    candidates,
    anchor: input.anchor
  }
  setJavaClickNavigationMenu(baseMenu)
  void hydrateJavaClickCandidatePreviews({
    ctx: input.ctx,
    candidates,
    symbolName: input.symbolName,
    token: input.token,
    onUpdates: (updates) => {
      if (input.token.isCancellationRequested || !input.isCurrent()) {
        return
      }
      const current = input.getMenu()
      if (!current || current.generation !== input.generation || !input.isFresh(current)) {
        return
      }
      const nextCandidates = applyJavaNavigationPreviewUpdates(current.candidates, updates)
      if (!nextCandidates) {
        return
      }
      input.setMenu({ ...current, candidates: nextCandidates })
      setJavaClickNavigationMenu({
        ...baseMenu,
        candidates: nextCandidates
      })
    }
  }).catch(() => {})
}

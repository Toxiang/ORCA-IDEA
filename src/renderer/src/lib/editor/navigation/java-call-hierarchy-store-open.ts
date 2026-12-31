import type * as Monaco from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import { resolveModelNavContext } from './monaco-navigation-context'
import { isJavaSemanticContext, javaNavigationSessionKey } from './java-semantic-query'
import {
  failJavaCallHierarchyPanel,
  getJavaCallHierarchySnapshot
} from './java-call-hierarchy-store-core'
import { createOriginTracking, resolveJavaCallHierarchyRefresh } from './java-call-hierarchy-origin'
import { startJavaCallHierarchy } from './java-call-hierarchy-store-request'
import type { JavaCallHierarchyDirection } from '../../../../../shared/java-navigation/java-navigation-contract'

export { clearJavaCallHierarchyOrigin } from './java-call-hierarchy-origin'

type JavaCallHierarchyOrigin = {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
}

export function refreshJavaCallHierarchy(): void {
  const current = getJavaCallHierarchySnapshot()
  if (!current.open) {
    return
  }
  const result = resolveJavaCallHierarchyRefresh(current.sessionKey)
  if (result.kind === 'none') {
    return
  }
  if (result.kind === 'failure') {
    failJavaCallHierarchyPanel(
      'unavailable',
      translate(result.messageKey, result.fallbackMessage),
      result.reason
    )
    return
  }
  startJavaCallHierarchy(result.snapshot, current.direction)
}

export function openJavaCallHierarchy(
  input: JavaCallHierarchyOrigin,
  direction: JavaCallHierarchyDirection = 'incoming'
): void {
  const ctx = resolveModelNavContext(input.model)
  if (!ctx || !isJavaSemanticContext(ctx)) {
    return
  }
  const tracking = createOriginTracking(input.model, input.position)
  startJavaCallHierarchy(
    {
      model: input.model,
      position: input.position,
      sessionKey: javaNavigationSessionKey(ctx),
      worktreeId: ctx.worktreeId,
      worktreePath: ctx.worktreePath,
      runtimeEnvironmentId: ctx.runtimeEnvironmentId,
      filePath: ctx.filePath,
      relativePath: ctx.relativePath,
      documentVersion: input.model.getVersionId(),
      documentText: input.model.getValue(),
      tracking
    },
    direction
  )
}

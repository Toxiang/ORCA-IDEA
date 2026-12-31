import { translate } from '@/i18n/i18n'
import { javaNavigationApi } from './java-semantic-query'
import { resolveModelNavContext } from './monaco-navigation-context'
import { javaCallHierarchyStatusFailure } from './java-call-hierarchy-status'
import { createCallHierarchyRootNode } from './java-call-hierarchy-tree'
import {
  callHierarchyPending,
  cancelAllJavaCallHierarchyPending,
  emitJavaCallHierarchy,
  failJavaCallHierarchyPanel,
  getJavaCallHierarchySnapshot,
  initialJavaCallHierarchyState,
  nextJavaCallHierarchyGeneration,
  nextJavaCallHierarchyNodeId,
  nextJavaCallHierarchyRequestId
} from './java-call-hierarchy-store-core'
import { requestJavaCallHierarchyExpand } from './java-call-hierarchy-store-expand'
import type { JavaCallHierarchyNode } from './java-call-hierarchy-types'
import type { JavaCallHierarchyDirection } from '../../../../../shared/java-navigation/java-navigation-contract'
import {
  setJavaCallHierarchyOrigin,
  type JavaCallHierarchySnapshot
} from './java-call-hierarchy-origin'

export function startJavaCallHierarchy(
  snapshot: JavaCallHierarchySnapshot,
  direction: JavaCallHierarchyDirection
): void {
  setJavaCallHierarchyOrigin(snapshot)
  cancelAllJavaCallHierarchyPending()
  const generation = nextJavaCallHierarchyGeneration()
  const base = {
    ...initialJavaCallHierarchyState(),
    open: true,
    prepareState: 'loading' as const,
    sessionKey: snapshot.sessionKey,
    worktreeId: snapshot.worktreeId,
    projectRoot: snapshot.worktreePath,
    runtimeEnvironmentId: snapshot.runtimeEnvironmentId,
    direction,
    generation
  }
  const api = javaNavigationApi()
  if (!api) {
    emitJavaCallHierarchy({
      ...base,
      prepareState: 'unavailable',
      message: translate(
        'components.javaCallHierarchy.errors.desktopApiUnavailable',
        '桌面 Java 导航 API 不可用。'
      ),
      reason: 'desktop-api-unavailable'
    })
    return
  }
  emitJavaCallHierarchy(base)
  const { model, position, documentVersion, documentText } = snapshot
  const requestId = nextJavaCallHierarchyRequestId()
  callHierarchyPending.set(requestId, { generation })
  void api
    .prepareCallHierarchy({
      worktreeId: snapshot.worktreeId,
      projectRoot: snapshot.worktreePath,
      executionHostId: 'local',
      runtimeEnvironmentId: snapshot.runtimeEnvironmentId,
      requestId,
      filePath: snapshot.filePath,
      relativePath: snapshot.relativePath,
      languageId: 'java',
      documentText,
      documentVersion,
      position: {
        line: Math.max(0, position.lineNumber - 1),
        character: Math.max(0, position.column - 1)
      }
    })
    .then((result) => {
      if (callHierarchyPending.get(requestId)?.generation !== generation) {
        return
      }
      callHierarchyPending.delete(requestId)
      if (
        getJavaCallHierarchySnapshot().generation !== generation ||
        !getJavaCallHierarchySnapshot().open
      ) {
        return
      }
      if (model && !model.isDisposed()) {
        if (model.getVersionId() !== documentVersion || model.getValue() !== documentText) {
          failJavaCallHierarchyPanel(
            'unavailable',
            translate(
              'components.javaCallHierarchy.errors.documentChanged',
              '文档在请求期间已变更，请重新运行调用层级。'
            ),
            'document-changed'
          )
          return
        }
        const currentCtx = resolveModelNavContext(model)
        if (
          currentCtx &&
          (currentCtx.worktreeId !== snapshot.worktreeId ||
            currentCtx.worktreePath !== snapshot.worktreePath ||
            currentCtx.filePath !== snapshot.filePath)
        ) {
          failJavaCallHierarchyPanel(
            'unavailable',
            translate(
              'components.javaCallHierarchy.errors.contextChanged',
              '编辑器上下文已变更，请重新运行调用层级。'
            ),
            'context-changed'
          )
          return
        }
      }
      const failure = javaCallHierarchyStatusFailure(result.status, result.error)
      if (failure) {
        failJavaCallHierarchyPanel(failure.state, failure.message, failure.reason, result.status)
        return
      }
      if (result.cancelled) {
        failJavaCallHierarchyPanel(
          'unavailable',
          translate(
            'components.javaCallHierarchy.errors.cancelled',
            '调用层级请求已取消，请重新运行。'
          ),
          'cancelled',
          result.status
        )
        return
      }
      if (result.roots.length === 0) {
        emitJavaCallHierarchy({
          ...getJavaCallHierarchySnapshot(),
          prepareState: 'empty',
          message: translate('components.javaCallHierarchy.empty', '当前位置没有可用的调用层级。'),
          reason: undefined,
          rootItems: [],
          rootIds: [],
          nodesById: {},
          status: result.status,
          externalTargetsSkipped: result.externalTargetsSkipped
        })
        return
      }
      const nodesById: Record<string, JavaCallHierarchyNode> = {}
      const rootIds: string[] = []
      for (const item of result.roots) {
        const nodeId = nextJavaCallHierarchyNodeId('call-root')
        rootIds.push(nodeId)
        nodesById[nodeId] = createCallHierarchyRootNode(nodeId, item)
      }
      emitJavaCallHierarchy({
        ...getJavaCallHierarchySnapshot(),
        prepareState: 'ready',
        message: undefined,
        reason: undefined,
        status: result.status,
        rootItems: result.roots,
        rootIds,
        nodesById,
        externalTargetsSkipped: result.externalTargetsSkipped
      })
      for (const rootId of rootIds) {
        void requestJavaCallHierarchyExpand(rootId, generation)
      }
    })
    .catch((error: unknown) => {
      callHierarchyPending.delete(requestId)
      if (
        getJavaCallHierarchySnapshot().generation !== generation ||
        !getJavaCallHierarchySnapshot().open
      ) {
        return
      }
      failJavaCallHierarchyPanel(
        'unavailable',
        translate(
          'components.javaCallHierarchy.errors.requestFailed',
          '调用层级请求失败：{{detail}}',
          {
            detail:
              error instanceof Error
                ? error.message
                : translate('components.javaCallHierarchy.errors.unknown', 'unknown')
          }
        ),
        'ipc-error'
      )
    })
}

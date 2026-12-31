import { useSyncExternalStore } from 'react'
import type {
  JavaNavigationQueryKind,
  JavaNavigationStatus
} from '../../../../../shared/java-navigation/java-navigation-contract'

export type JavaNavigationQuerySource = 'semantic' | 'syntax' | 'unavailable'

export type JavaNavigationUiQuery = {
  kind: JavaNavigationQueryKind
  source: JavaNavigationQuerySource
  count: number
  externalTargetsSkipped?: number
  status: JavaNavigationStatus
  reason?: string
}

export type JavaNavigationUiState = {
  key: string | null
  worktreeId: string | null
  status: JavaNavigationStatus | null
  query: JavaNavigationUiQuery | null
}

let snapshot: JavaNavigationUiState = {
  key: null,
  worktreeId: null,
  status: null,
  query: null
}
const listeners = new Set<() => void>()

function emit(next: JavaNavigationUiState): void {
  snapshot = next
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeJavaNavigationStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getJavaNavigationStatusSnapshot(): JavaNavigationUiState {
  return snapshot
}

export function useJavaNavigationUiState(): JavaNavigationUiState {
  return useSyncExternalStore(
    subscribeJavaNavigationStatus,
    getJavaNavigationStatusSnapshot,
    getJavaNavigationStatusSnapshot
  )
}

function worktreeIdFromKey(key: string): string | null {
  const separator = key.indexOf('|')
  return separator > 0 ? key.slice(0, separator) : null
}

export function setActiveJavaNavigationStatus(
  status: JavaNavigationStatus,
  key: string,
  worktreeId?: string,
  resetQuery = false
): void {
  const nextWorktreeId =
    worktreeId ?? (snapshot.key === key ? snapshot.worktreeId : null) ?? worktreeIdFromKey(key)
  if (snapshot.key === key && snapshot.status) {
    emit({
      ...snapshot,
      worktreeId: nextWorktreeId,
      status,
      query: resetQuery ? null : snapshot.query
    })
    return
  }
  emit({ key, worktreeId: nextWorktreeId, status, query: null })
}

export function clearActiveJavaNavigationStatus(key: string): void {
  if (snapshot.key !== key) {
    return
  }
  emit({ key: null, worktreeId: null, status: null, query: null })
}

export function javaNavigationStateLabel(state: JavaNavigationStatus['state']): string {
  switch (state) {
    case 'idle':
      return '未启动'
    case 'disabled':
      return '未启用'
    case 'starting':
      return '启动中'
    case 'importing':
      return '导入中…'
    case 'ready':
      return '就绪'
    case 'unavailable':
      return '不可用'
  }
}

export function javaNavigationKindLabel(kind: JavaNavigationQueryKind): string {
  switch (kind) {
    case 'definition':
      return '定义'
    case 'typeDefinition':
      return '类型定义'
    case 'implementation':
      return '实现'
    case 'references':
      return '引用'
  }
}

export function recordJavaNavigationQuery(query: JavaNavigationUiQuery, key?: string): void {
  const nextKey = key ?? snapshot.key
  if (!nextKey) {
    return
  }
  emit({
    key: nextKey,
    worktreeId:
      snapshot.key === nextKey && snapshot.worktreeId
        ? snapshot.worktreeId
        : worktreeIdFromKey(nextKey),
    status: query.status,
    query
  })
}

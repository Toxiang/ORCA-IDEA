import { useSyncExternalStore } from 'react'
import type { JavaUsageDeclaration } from './java-usage-declarations'

export type JavaClickNavigationSource = 'semantic' | 'syntax'
export type JavaClickNavigationMode = 'definition' | 'usages' | 'implementation'
export type JavaClickNavigationPreviewStatus = 'pending' | 'loaded' | 'unavailable'

export type JavaClickNavigationCandidate = {
  springLabel?: string
  id: string
  signature: string
  symbolName: string
  filePath: string
  relativePath: string
  line: number
  column: number
  endLine: number
  endColumn: number
  lineText: string
  previewStatus?: JavaClickNavigationPreviewStatus
}

export type JavaClickNavigationAnchor = {
  left: number
  top: number
  right: number
  bottom: number
}

export type JavaClickNavigationMenu = {
  mode: JavaClickNavigationMode
  declaration?: Pick<JavaUsageDeclaration, 'kind' | 'owner'>
  originPath?: string
  symbolName: string
  worktreePath?: string | null
  source: JavaClickNavigationSource
  sourceLabel: string
  candidates: JavaClickNavigationCandidate[]
  anchor: JavaClickNavigationAnchor
}

export type JavaNavigationHint = {
  mode: JavaClickNavigationMode
  symbolName?: string
  message: string
  anchor: JavaClickNavigationAnchor
}

let menu: JavaClickNavigationMenu | null = null
let hint: JavaNavigationHint | null = null
const listeners = new Set<() => void>()
let dismissHandler: (() => void) | null = null

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function emit(next: JavaClickNavigationMenu | null): void {
  menu = next
  notify()
}

export function getJavaClickNavigationMenu(): JavaClickNavigationMenu | null {
  return menu
}

export function subscribeJavaClickNavigationMenu(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useJavaClickNavigationMenu(): JavaClickNavigationMenu | null {
  return useSyncExternalStore(
    subscribeJavaClickNavigationMenu,
    getJavaClickNavigationMenu,
    getJavaClickNavigationMenu
  )
}

export function setJavaClickNavigationMenu(next: JavaClickNavigationMenu): void {
  emit(next)
}

export function clearJavaClickNavigationMenu(): void {
  if (menu !== null) {
    emit(null)
  }
}

export function getJavaNavigationHint(): JavaNavigationHint | null {
  return hint
}

export function useJavaNavigationHint(): JavaNavigationHint | null {
  return useSyncExternalStore(
    subscribeJavaClickNavigationMenu,
    getJavaNavigationHint,
    getJavaNavigationHint
  )
}

export function setJavaNavigationHint(next: JavaNavigationHint): void {
  hint = next
  notify()
}

export function clearJavaNavigationHint(): void {
  if (hint !== null) {
    hint = null
    notify()
  }
}

export function setJavaClickNavigationDismissHandler(handler: (() => void) | null): void {
  dismissHandler = handler
}

export function dismissJavaClickNavigation(): void {
  clearJavaClickNavigationMenu()
  dismissHandler?.()
}

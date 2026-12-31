import { Suspense, useEffect, useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { RightSidebar } from '../right-sidebar-preload'
import { useContextualRightToolState } from './contextual-right-tool-state'
import { JavaProjectToolDock } from './JavaProjectToolDock'

export function ContextualRightDock(): React.JSX.Element | null {
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const state = useContextualRightToolState()
  const previousWorktreeRef = useRef<string | null>(activeWorktreeId)
  useEffect(() => {
    if (previousWorktreeRef.current !== null && previousWorktreeRef.current !== activeWorktreeId) {
      appStoreActions.closeProjectTool()
      appStoreActions.closeBottomTool()
    }
    previousWorktreeRef.current = activeWorktreeId
  }, [activeWorktreeId])
  if (state.mode === 'java') {
    return <JavaProjectToolDock activeTab={state.activeJavaTab} />
  }
  if (state.mode === 'bot') {
    return (
      <Suspense fallback={null}>
        <RightSidebar />
      </Suspense>
    )
  }
  return null
}

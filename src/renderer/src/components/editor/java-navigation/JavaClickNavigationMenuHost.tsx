import { Suspense, useSyncExternalStore } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import {
  getJavaClickNavigationMenu,
  subscribeJavaClickNavigationMenu,
  useJavaNavigationHint
} from '@/lib/editor/navigation/java-click-navigation-store'

import { JavaLibraryHost } from './JavaLibraryHost'
const JavaClickNavigationMenu = lazy(() =>
  import('./JavaClickNavigationMenu').then((module) => ({
    default: module.JavaClickNavigationMenu
  }))
)
const JavaNavigationHint = lazy(() =>
  import('./JavaNavigationHint').then((module) => ({
    default: module.JavaNavigationHint
  }))
)

export function JavaClickNavigationMenuHost(): React.JSX.Element | null {
  const menu = useSyncExternalStore(
    subscribeJavaClickNavigationMenu,
    getJavaClickNavigationMenu,
    getJavaClickNavigationMenu
  )
  const hint = useJavaNavigationHint()
  return (
    <>
      <JavaLibraryHost />
      <Suspense fallback={null}>
        {menu ? (
          <JavaClickNavigationMenu menu={menu} />
        ) : hint ? (
          <JavaNavigationHint hint={hint} />
        ) : null}
      </Suspense>
    </>
  )
}

import type React from 'react'
import type { AppChromeLayout } from './use-app-chrome-layout'

type LeftColumnLayout = Pick<
  AppChromeLayout,
  | 'appRailVisible'
  | 'showSidebar'
  | 'sidebarOpen'
  | 'listHiddenByRailPage'
  | 'leftTitlebarChromeLayout'
  | 'leftSidebarStyle'
>

export function AppShellLeftColumn({
  layout,
  titlebarLeftControls,
  list
}: {
  layout: LeftColumnLayout
  titlebarLeftControls: React.ReactNode
  list: React.ReactNode
}): React.JSX.Element | null {
  if (!layout.showSidebar) {
    return null
  }
  const { appRailVisible, sidebarOpen, listHiddenByRailPage, leftSidebarStyle } = layout
  const { shouldMount, isFloating } = layout.leftTitlebarChromeLayout
  if (!appRailVisible && !shouldMount) {
    return <>{list}</>
  }
  // Retain the list while app pages hide it so drafts and scroll state survive navigation.
  return (
    <div
      data-app-left-column=""
      data-sidebar-tinted={sidebarOpen && leftSidebarStyle ? '' : undefined}
      className={`flex min-h-0 shrink-0 flex-col${sidebarOpen ? '' : ' relative w-0'}`}
    >
      {shouldMount && !appRailVisible ? (
        <div
          className={`titlebar-left${isFloating ? ' titlebar-left-floating absolute top-0 left-0 z-20 w-max border-r border-border' : ''}`}
          style={sidebarOpen ? leftSidebarStyle : undefined}
        >
          {titlebarLeftControls}
        </div>
      ) : null}
      <div
        data-left-column-list={appRailVisible ? '' : undefined}
        className={`flex min-h-0 flex-1 *:grow${listHiddenByRailPage ? ' overflow-hidden' : ''}`}
      >
        {list}
      </div>
    </div>
  )
}

import React from 'react'
import '@/components/terminal-pane/terminal-styles'
import { WorkspaceProjectSidebarContext } from './TerminalWorkbenchContainer'
import { TerminalSurface } from './TerminalSurface'
import { useTerminalController } from './use-terminal-controller'

function Terminal(): React.JSX.Element | null {
  const controller = useTerminalController()
  const projectSidebar = React.useContext(WorkspaceProjectSidebarContext)
  return (
    <>
      {!controller.effectiveActiveLayout && projectSidebar}
      <TerminalSurface controller={controller} />
    </>
  )
}

export default React.memo(Terminal)

import { createContext, useContext } from 'react'

export type WorktreeContextMenuAnchorHandle = (anchor: HTMLElement) => void

export const WorktreeContextMenuOpenContext = createContext<WorktreeContextMenuAnchorHandle | null>(
  null
)

export function useWorktreeContextMenuOpenAnchor(): WorktreeContextMenuAnchorHandle | null {
  return useContext(WorktreeContextMenuOpenContext)
}

import { createContext, useContext } from 'react'

export type WorkspaceConversationRowContextValue = {
  expanded: boolean
  expand: () => void
  toggle: () => void
  listId: string
}

export const WorkspaceConversationRowContext =
  createContext<WorkspaceConversationRowContextValue | null>(null)

export function useWorkspaceConversationRow(): WorkspaceConversationRowContextValue | null {
  return useContext(WorkspaceConversationRowContext)
}

export type WorkspaceGitTool =
  | 'reset'
  | 'tag'
  | 'checkout'
  | 'merge'
  | 'stash'
  | 'unstash'
  | 'patch'
  | 'remotes'
  | 'amend'
export type WorkspaceGitRequest = {
  worktreePath: string
  tool: WorkspaceGitTool
  run?: { expectedHead: string; value: string; url?: string }
}
export type WorkspaceGitResult = { head: string; text: string }

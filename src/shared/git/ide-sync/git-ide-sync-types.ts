export type GitIdeRemote = {
  name: string
  url: string
}

export type GitIdeLocalBranch = {
  name: string
  oid: string
  upstreamRemote: string | null
  upstreamBranch: string | null
}

export type GitIdeRemoteBranch = {
  remote: string
  name: string
  ref: string
  oid: string
}

export type GitIdeTag = {
  name: string
  oid: string
  annotated: boolean
}

export type GitIdeContext = {
  worktreePath: string
  head: string | null
  currentBranch: string | null
  detached: boolean
  remotes: GitIdeRemote[]
  localBranches: GitIdeLocalBranch[]
  remoteBranches: GitIdeRemoteBranch[]
  tags: GitIdeTag[]
  dirty: boolean
  operation: string | null
}

export type GitIdeCommitSummary = {
  id: string
  shortId: string
  subject: string
  author: string
  email: string
  date: string
  parents: string[]
}

export type GitPullStrategy = 'merge' | 'rebase' | 'ff-only'

export type GitPullPreviewRequest = {
  worktreePath: string
  worktreeId?: string
  remote?: string
  sourceBranch?: string
}

export type GitPullPreview = {
  token: string
  basis: 'local-cache'
  head: string
  branch: string
  remote: string
  fetchUrl: string
  sourceBranch: string
  sourceRef: string
  sourceOid: string | null
  ahead: number | null
  behind: number | null
  localChanges: { path: string; status: string }[]
  operation: string | null
  lastFetchedAt: string | null
  canPull: boolean
  reason?: string
}

export type GitPullExecuteRequest = {
  worktreePath: string
  worktreeId?: string
  token: string
  head: string
  remote: string
  sourceBranch: string
  strategy: GitPullStrategy
}

export type GitPushPreviewRequest = {
  worktreePath: string
  worktreeId?: string
  localBranch?: string
  remote?: string
  targetBranch?: string
}

export type GitPushTagMode = 'none' | 'branch' | 'all'

export type GitPushPreview = {
  token: string
  basis: 'local-cache'
  head: string
  localBranch: string
  localOid: string
  remote: string
  fetchUrl: string
  pushUrl: string
  targetBranch: string
  targetRef: string
  targetExists: boolean
  targetOid: string | null
  commits: GitIdeCommitSummary[]
  branchTags: number
  allTags: number
  protectedTarget: boolean
  forceAllowed: boolean
  protectedReason?: string
  canPush: boolean
  reason?: string
}

export type GitPushExecuteRequest = {
  worktreePath: string
  worktreeId?: string
  token: string
  localBranch: string
  localOid: string
  remote: string
  targetBranch: string
  forceWithLease: boolean
  setUpstream: boolean
  tagMode: GitPushTagMode
}

export type GitPushExecuteResult = {
  pushed: boolean
  pushedTags: number
  setUpstream: boolean
}

export type GitIdeCommitPreviewRequest = {
  worktreePath: string
  worktreeId?: string
  commitOid: string
}

export type GitIdeCommitPreview = {
  commitOid: string
  files: { status: string; path: string; oldPath?: string }[]
  patch: string
  truncated: boolean
}

export type GitRemoteMutationRequest = {
  worktreePath: string
  worktreeId?: string
  action: 'fetch' | 'add' | 'set-url' | 'rename' | 'remove'
  name: string
  newName?: string
  url?: string
}

export type GitIdeCompareRefRequest = {
  worktreePath: string
  worktreeId?: string
  ref: string
}

export type GitIdeCompareRefResult = {
  head: string
  ref: string
  refOid: string | null
  mergeBase: string | null
  ahead: number
  behind: number
  aheadCommits: GitIdeCommitSummary[]
  behindCommits: GitIdeCommitSummary[]
  files: { status: string; path: string; oldPath?: string }[]
}

export type GitBranchOpRequest = {
  worktreePath: string
  worktreeId?: string
  action:
    | 'checkout'
    | 'checkout-track'
    | 'create-branch'
    | 'rename-branch'
    | 'delete-local'
    | 'delete-remote'
    | 'merge'
    | 'rebase'
    | 'push-tag'
    | 'set-upstream'
  name?: string
  newName?: string
  startRef?: string
  remote?: string
  branch?: string
  expectedOid?: string
  ref?: string
}

export type GitBranchOpResult = {
  message?: string
}

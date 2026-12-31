const unavailable = async (): Promise<never> => {
  throw new Error('Git dialogs are available for local desktop workspaces only.')
}

export function createWebGitIdeUnavailableApi() {
  return {
    ideContext: unavailable,
    idePullPreview: unavailable,
    idePull: unavailable,
    idePushPreview: unavailable,
    idePush: unavailable,
    ideCommitPreview: unavailable,
    ideRemoteMutation: unavailable,
    ideCompareRef: unavailable,
    ideBranchOp: unavailable
  }
}

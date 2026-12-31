import { useGitIdeDialogStore } from '@/lib/source-control/ide/git-ide-dialog-store'
import { GitPullDialog } from './GitPullDialog'
import { GitPushDialog } from './GitPushDialog'
import { GitRemotesDialog } from './GitRemotesDialog'
import { GitCompareDialog, GitConfirmDialog, GitPromptDialog } from './GitIdeUtilityDialogs'

export function GitIdeDialogHost(): React.JSX.Element | null {
  const dialog = useGitIdeDialogStore((state) => state.dialog)
  if (!dialog) {
    return null
  }
  switch (dialog.kind) {
    case 'pull':
      return <GitPullDialog key={`${dialog.worktreeId}:pull`} request={dialog} />
    case 'push':
      return <GitPushDialog key={`${dialog.worktreeId}:push`} request={dialog} />
    case 'remotes':
      return <GitRemotesDialog key={`${dialog.worktreeId}:remotes`} request={dialog} />
    case 'compare':
      return <GitCompareDialog key={`${dialog.worktreeId}:${dialog.ref}`} request={dialog} />
    case 'prompt':
      return <GitPromptDialog key={`${dialog.worktreeId}:${dialog.prompt}`} request={dialog} />
    case 'confirm':
      return <GitConfirmDialog key={`${dialog.worktreeId}:confirm`} request={dialog} />
    default:
      return null
  }
}

export default GitIdeDialogHost

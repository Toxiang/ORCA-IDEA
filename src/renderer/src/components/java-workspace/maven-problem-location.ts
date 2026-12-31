import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { lineRevealNeedsSourceView } from '@/components/editor/view-mode/markdown-preview-controls'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import type { MavenProblem } from '@/lib/java-workspace/use-java-workspace'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { scheduleEditorLineReveal } from '@/store/slices/editor/focus/editor-focus-reveal'

export async function openMavenProblem(
  problem: MavenProblem,
  worktreeId: string,
  executionHostId: ExecutionHostId | null
): Promise<void> {
  const workspace = useAppStore
    .getState()
    .getKnownWorktreeById(worktreeId, executionHostId ?? undefined)
  const canApply = (): boolean => {
    const state = useAppStore.getState()
    return (
      state.activeWorktreeId === worktreeId &&
      state.activeWorkspaceExecutionHostId === executionHostId
    )
  }
  const root = workspaceFileRoot(workspace)
  const relativePath = root && relativePathInsideRoot(root, problem.filePath)
  if (!relativePath || !canApply()) {
    return
  }
  const language = detectLanguage(relativePath)
  const fileId = await appStoreActions.openFile(
    { filePath: problem.filePath, relativePath, worktreeId, language, mode: 'edit' },
    {
      executionHostId: executionHostId ?? undefined,
      focusEditor: true,
      requireSelectionForResult: true
    }
  )
  if (!fileId || !canApply()) {
    return
  }
  if (lineRevealNeedsSourceView(problem.filePath, language)) {
    appStoreActions.setMarkdownViewMode(fileId, 'source')
  }
  scheduleEditorLineReveal(
    useAppStore.getState,
    problem.filePath,
    problem.line,
    problem.column,
    fileId,
    { canApply }
  )
}

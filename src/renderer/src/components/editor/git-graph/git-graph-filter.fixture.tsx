import type { Worktree } from '../../../../../shared/worktree/types'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { FIXTURE_REPO, makeWorktree } from '../../sidebar/worktree-card-slot-fixture-seeds'
import { GitGraphBranchTree } from './git-graph-branch-tree'
import { useGitGraphRefs } from './use-git-graph-refs'

const worktree: Worktree = {
  ...makeWorktree({ id: 'wt-graph', name: 'graph', agents: [] }, 0),
  hostId: 'local'
}
const LONG_PATH =
  '/home/dev/workspaces/acme_platform/services/billing_reconciliation_worker/packages/ledger_snapshots/2024_q3_exports'

function BranchTreeWithRefs() {
  const refs = useGitGraphRefs(worktree.id)
  return (
    <GitGraphBranchTree
      refs={refs.refs}
      filter="all"
      onChange={() => {}}
      loading={refs.loading}
      error={refs.error}
      capable={refs.capable}
      className="h-full"
    />
  )
}

// A git error that quotes a long path wraps inside the branch tree.
export const longPathError = defineFixture({
  width: 360,
  store: { repos: [FIXTURE_REPO], worktreesByRepo: { [FIXTURE_REPO.id]: [worktree] } },
  setup: () => {
    window.api.git.refs = () =>
      Promise.reject(new Error(`fatal: not a git repository: '${LONG_PATH}/.git'`))
  },
  render: () => (
    <div className="h-[260px]">
      <BranchTreeWithRefs />
    </div>
  ),
  interact: async (frame) => {
    void frame
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
})

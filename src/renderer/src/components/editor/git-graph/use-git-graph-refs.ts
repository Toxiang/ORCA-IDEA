import { useEffect, useState } from 'react'
import { gitGraphScope, useGitGraphScope } from '@/lib/source-control/graph/git-graph-tab'
import { getRuntimeGitRefs } from '@/runtime/source-control/git/runtime-git-status-client'
import { runtimeEnvironmentSupportsCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import { GIT_HISTORY_REFS_CAPABILITY } from '../../../../../shared/source-control/runtime/git-graph-capabilities'
import { readGitCommandFailureMessage } from '@/components/right-sidebar/source-control/commit/git-command-failure-message'
import type { GitHistoryItemRef } from '../../../../../shared/git/history/git-history-types'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

type RefsState = {
  owner: string
  refs: GitHistoryItemRef[]
  loading: boolean
  capable: boolean | null
  error?: string
}

export function useGitGraphRefs(worktreeId: string, executionHostId?: ExecutionHostId) {
  const scope = useGitGraphScope(worktreeId, executionHostId)
  const owner = JSON.stringify([worktreeId, scope?.route, scope?.worktree.path, executionHostId])
  const [reloadToken, setReloadToken] = useState(0)
  const [state, setState] = useState<RefsState>({
    owner: '',
    refs: [],
    loading: true,
    capable: null
  })
  useEffect(() => {
    let live = true
    setState({ owner, refs: [], loading: true, capable: null })
    const current = gitGraphScope(worktreeId, undefined, executionHostId)
    if (!current) {
      setState({ owner, refs: [], loading: false, capable: false })
      return
    }
    const probe =
      current.target.kind === 'local'
        ? Promise.resolve(true)
        : runtimeEnvironmentSupportsCapability(
            current.target.environmentId,
            GIT_HISTORY_REFS_CAPABILITY
          )
    void probe
      .then(async (capable) => {
        if (!live) {
          return
        }
        if (!capable) {
          setState({ owner, refs: [], loading: false, capable: false })
          return
        }
        try {
          const refs = await getRuntimeGitRefs({
            target: current.target,
            worktreeId,
            worktreePath: current.worktree.path,
            connectionId: current.connectionId ?? undefined
          })
          if (live) {
            setState({ owner, refs, loading: false, capable: true })
          }
        } catch (cause) {
          if (live) {
            setState({
              owner,
              refs: [],
              loading: false,
              capable: true,
              error: readGitCommandFailureMessage(cause) ?? String(cause)
            })
          }
        }
      })
      .catch(() => {
        if (live) {
          setState({ owner, refs: [], loading: false, capable: null })
        }
      })
    return () => {
      live = false
    }
  }, [owner, worktreeId, executionHostId, reloadToken])
  const current = state.owner === owner ? state : { owner, refs: [], loading: true, capable: null }
  return {
    ...current,
    reload: () => setReloadToken((value) => value + 1)
  }
}

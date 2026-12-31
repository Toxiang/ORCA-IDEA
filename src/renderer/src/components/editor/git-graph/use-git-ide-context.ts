import { useCallback, useEffect, useState } from 'react'
import type { GitIdeContext } from '../../../../../shared/git/ide-sync/git-ide-sync-types'

export function useGitIdeContext(worktreeId: string, worktreePath: string | null, enabled = true) {
  const [context, setContext] = useState<GitIdeContext | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  useEffect(() => {
    if (!enabled || !worktreePath) {
      setContext(null)
      return
    }
    let live = true
    void window.api.git
      .ideContext({ worktreeId, worktreePath })
      .then((next) => {
        if (live) {
          setContext(next)
        }
      })
      .catch(() => {
        if (live) {
          setContext(null)
        }
      })
    return () => {
      live = false
    }
  }, [worktreeId, worktreePath, enabled, reloadToken])
  const reload = useCallback(() => setReloadToken((value) => value + 1), [])
  return { context, reload }
}

import { describe, expect, it } from 'vitest'
import {
  resolveGitMenuBranchSummary,
  resolveGitMenuDisplayItems,
  resolveGitMenuItems
} from './source-control-git-menu-items'
import { CHANGED_STATES, STATES } from './source-control-dropdown-items.test-fixture'

function actions(input: Parameters<typeof resolveGitMenuItems>[0]) {
  return Object.fromEntries(resolveGitMenuItems(input).map((item) => [item.kind, item]))
}

describe('resolveGitMenuItems', () => {
  it('always offers Fetch, Pull and Push and disables Pull until an upstream exists', () => {
    const items = resolveGitMenuItems(STATES.unpublished)
    expect(items.map((item) => item.kind)).toEqual(['fetch', 'pull', 'push'])
    expect(items.find((item) => item.kind === 'fetch')?.disabled).toBe(false)
    expect(items.find((item) => item.kind === 'pull')?.disabled).toBe(true)
    expect(items.find((item) => item.kind === 'push')).toMatchObject({
      disabled: false,
      status: 'Sets upstream'
    })
  })

  it('shows ahead and behind counts for Push and Pull', () => {
    const ahead = actions(STATES.ahead)
    expect(ahead.push.status).toBe('↑2')
    expect(ahead.pull.status).toBe('Up to date')
    const behind = actions(STATES.behindUpstream)
    expect(behind.pull.status).toBe('↓3')
    expect(behind.push.status).toBe('Up to date')
    const diverged = actions(STATES.diverged)
    expect(diverged.push.status).toBe('↑3')
    expect(diverged.pull.status).toBe('↓2')
  })

  it('keeps Fetch as the refresh path during a conflict but blocks Pull and Push', () => {
    const merge = actions(STATES.mergeConflict)
    expect(merge.fetch.disabled).toBe(false)
    expect(merge.pull.disabled).toBe(true)
    expect(merge.push.disabled).toBe(true)
    const rebase = actions(STATES.rebaseConflict)
    expect(rebase.fetch.disabled).toBe(false)
    expect(rebase.pull.disabled).toBe(true)
    expect(rebase.push.disabled).toBe(true)
  })

  it('respects the post-rebase suppression and preserves Pull for force-push twins', () => {
    const rebased = actions(CHANGED_STATES.orcaRebased)
    expect(rebased.fetch.disabled).toBe(false)
    expect(rebased.pull.disabled).toBe(true)
    expect(rebased.push.disabled).toBe(true)
    const twins = actions(CHANGED_STATES.twinsAfterOrcaRebase)
    expect(twins.pull.disabled).toBe(false)
    expect(twins.push.disabled).toBe(true)
  })

  it('disables every remote action while a remote operation is active', () => {
    expect(resolveGitMenuItems(STATES.busy).every((item) => item.disabled)).toBe(true)
  })

  it('clears the previous target Push counts while a routing snapshot is not ready', () => {
    const stale = resolveGitMenuItems(STATES.ahead)
    const push = stale.find((item) => item.kind === 'push')
    expect(push?.status).toBe('↑2')
    const loading = resolveGitMenuDisplayItems(stale, 'loading')
    expect(loading.find((item) => item.kind === 'push')?.status).toBeUndefined()
    expect(loading.find((item) => item.kind === 'push')?.title).not.toBe(push?.title)
    expect(loading.find((item) => item.kind === 'pull')?.status).toBe(
      stale.find((item) => item.kind === 'pull')?.status
    )
    const unavailable = resolveGitMenuDisplayItems(stale, 'unavailable')
    expect(unavailable.find((item) => item.kind === 'push')?.status).not.toBe('↑2')
    expect(resolveGitMenuDisplayItems(stale, 'ready')).toBe(stale)
  })

  it('does not reuse pull counts for Push when Git pushes to a different target', () => {
    const routed = actions({
      ...STATES.ahead,
      prState: null,
      upstreamStatus: {
        hasUpstream: true,
        upstreamName: 'upstream/topic',
        ahead: 1,
        behind: 2,
        trackingTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pullTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pushTarget: {
          state: 'known',
          remoteName: 'fork',
          branchName: 'topic',
          name: 'fork/topic'
        },
        pushStatus: { state: 'unknown', reason: 'remote-tracking-ref-missing' }
      }
    })
    expect(routed.pull.status).toBe('↓2')
    expect(routed.push.status).not.toBe('↑1')
    expect(routed.push.status).not.toBe('Up to date')
    expect(routed.push.title).toContain('fork/topic')
    expect(routed.push.disabled).toBe(false)
  })

  it('uses push-side counts for a known distinct push target and unknown when it cannot resolve', () => {
    const known = actions({
      ...STATES.ahead,
      prState: null,
      upstreamStatus: {
        hasUpstream: true,
        upstreamName: 'upstream/topic',
        ahead: 1,
        behind: 1,
        trackingTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pullTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pushTarget: {
          state: 'known',
          remoteName: 'fork',
          branchName: 'topic',
          name: 'fork/topic'
        },
        pushStatus: { state: 'known', ahead: 2, behind: 0 }
      }
    })
    expect(known.push.status).toBe('↑2')
    expect(known.pull.status).toBe('↓1')
    expect(known.push.title).toContain('fork/topic')
    const unknown = actions({
      ...STATES.ahead,
      prState: null,
      upstreamStatus: {
        hasUpstream: true,
        upstreamName: 'upstream/topic',
        ahead: 1,
        behind: 0,
        trackingTarget: { state: 'unset' },
        pullTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pushTarget: { state: 'unknown', reason: 'network-verification-required' },
        pushStatus: { state: 'unknown', reason: 'push-target-unknown' }
      }
    })
    expect(unknown.push.status).not.toBe('↑1')
    expect(unknown.push.status).not.toBe('Up to date')
    expect(unknown.push.disabled).toBe(false)
  })
})

describe('resolveGitMenuBranchSummary', () => {
  const gitIdentity = (branchName: string) => ({ kind: 'branch' as const, branchName })

  it('reports trusted tracking, pull and push targets independently', () => {
    const tracking = resolveGitMenuBranchSummary({
      branchName: 'topic',
      gitIdentityDisplay: gitIdentity('topic'),
      upstreamStatus: {
        hasUpstream: true,
        upstreamName: 'fork/topic',
        trackingTarget: {
          state: 'known',
          remoteName: 'upstream',
          branchName: 'topic',
          name: 'upstream/topic'
        },
        pullTarget: {
          state: 'known',
          remoteName: 'fork',
          branchName: 'topic',
          name: 'fork/topic'
        },
        pushTarget: {
          state: 'known',
          remoteName: 'fork',
          branchName: 'topic',
          name: 'fork/topic'
        }
      },
      pushTarget: null
    })
    expect(tracking).toEqual({
      branchName: 'topic',
      tracking: { name: 'upstream/topic', state: 'known' },
      pullTarget: { name: 'fork/topic', state: 'known' },
      pushTarget: { name: 'fork/topic', state: 'known' }
    })
    const unset = resolveGitMenuBranchSummary({
      branchName: 'topic',
      gitIdentityDisplay: gitIdentity('topic'),
      upstreamStatus: {
        hasUpstream: false,
        trackingTarget: { state: 'unset' },
        pullTarget: { state: 'unset' },
        pushTarget: {
          state: 'known',
          remoteName: 'origin',
          branchName: 'topic',
          name: 'origin/topic'
        }
      },
      pushTarget: null
    })
    expect(unset).toMatchObject({
      tracking: { name: null, state: 'unset' },
      pullTarget: { name: null, state: 'unset' },
      pushTarget: { name: 'origin/topic', state: 'known' }
    })
    const loading = resolveGitMenuBranchSummary({
      branchName: 'topic',
      gitIdentityDisplay: gitIdentity('topic'),
      upstreamStatus: {
        hasUpstream: true,
        upstreamName: 'origin/topic',
        trackingTarget: {
          state: 'known',
          remoteName: 'origin',
          branchName: 'topic',
          name: 'origin/topic'
        }
      },
      routingLoading: true,
      pushTarget: null
    })
    expect(loading).toMatchObject({
      tracking: { name: null, state: 'loading' },
      pullTarget: { name: null, state: 'loading' },
      pushTarget: { name: null, state: 'loading' }
    })
  })

  it('does not infer push target from the pull side without routing metadata', () => {
    const different = resolveGitMenuBranchSummary({
      branchName: 'topic',
      gitIdentityDisplay: gitIdentity('topic'),
      upstreamStatus: { hasUpstream: true, upstreamName: 'upstream/topic' },
      pushTarget: null
    })
    expect(different).toMatchObject({
      tracking: { name: null, state: 'unknown' },
      pullTarget: { name: 'upstream/topic', state: 'known' },
      pushTarget: { name: null, state: 'unknown' }
    })
    const explicit = resolveGitMenuBranchSummary({
      branchName: 'topic',
      gitIdentityDisplay: gitIdentity('topic'),
      upstreamStatus: { hasUpstream: true, upstreamName: 'fork/topic' },
      pushTarget: { remoteName: 'fork', branchName: 'topic' }
    })
    expect(explicit.pushTarget).toEqual({ name: 'fork/topic', state: 'known' })
  })

  it('uses detached identity text when no local branch is checked out', () => {
    const summary = resolveGitMenuBranchSummary({
      branchName: '',
      gitIdentityDisplay: {
        kind: 'detached',
        shortHead: 'abcdef1',
        sidebarLabel: 'Detached HEAD @ abcdef1',
        sourceControlLabel: 'Detached HEAD · abcdef1',
        tooltip: 'Detached HEAD at abcdef1'
      },
      upstreamStatus: {
        hasUpstream: false,
        trackingTarget: { state: 'unset' },
        pullTarget: { state: 'unset' },
        pushTarget: { state: 'unknown' }
      },
      pushTarget: null
    })
    expect(summary.branchName).toBe('Detached HEAD · abcdef1')
  })
})

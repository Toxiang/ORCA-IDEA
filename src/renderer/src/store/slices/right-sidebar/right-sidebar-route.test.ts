import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { createUIStore, makePersistedUI } from '../ui/ui-slice-test-harness'
import { getExplorerTreeView } from './right-sidebar-route'

const initial = useAppStore.getState()

afterEach(() => {
  useAppStore.setState(initial, true)
})

describe('Files search routing', () => {
  it('normalizes legacy Files routes without reopening the main-window right sidebar on sync', () => {
    for (const ui of [
      { rightSidebarTab: 'search' },
      { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'search' }
    ] as const) {
      const store = createUIStore()
      store.setState({ rightSidebarOpenBeforeBots: null })
      const persisted = makePersistedUI({ ...ui, rightSidebarOpen: true })
      store.getState().hydratePersistedUI(persisted, 'startup')
      store.getState().hydratePersistedUI(persisted, 'sync')
      expect(store.getState()).toMatchObject({
        rightSidebarOpen: false,
        rightSidebarTab: 'vault',
        rightSidebarExplorerView: 'files'
      })
    }
  })

  it('never shows an open tree while a seeded search opens', () => {
    useAppStore.setState({
      activeWorktreeId: 'wt-1',
      leftSidebarView: 'workspaces',
      sidebarOpen: false,
      rightSidebarOpen: true,
      rightSidebarTab: 'explorer',
      rightSidebarEffectiveTab: 'explorer'
    })
    const treeViews: string[] = []
    const stop = useAppStore.subscribe((state) => {
      if (state.leftSidebarView === 'project' && state.sidebarOpen) {
        treeViews.push(getExplorerTreeView(state))
      }
    })
    useAppStore.getState().showRightSidebarSearch({ query: 'cart' })
    stop()
    expect(treeViews).toEqual(['search'])
    expect(useAppStore.getState().rightSidebarOpen).toBe(false)
    expect(useAppStore.getState().rightSidebarExplorerView).toBe('files')
    expect(useAppStore.getState().fileSearchStateByWorktree['wt-1']?.seedKind).toBe('query')
  })

  it('keeps a pending query seed when Find in Folder follows it', () => {
    useAppStore.setState({ activeWorktreeId: 'wt-1' })
    useAppStore.getState().showRightSidebarSearch({ query: 'cart' })
    useAppStore.getState().showRightSidebarSearch({ includePattern: 'src/**' })
    expect(useAppStore.getState().fileSearchStateByWorktree['wt-1']).toMatchObject({
      query: 'cart',
      includePattern: 'src/**',
      seedKind: 'query'
    })
  })

  it('seeds Find in Folder over a live draft that was never searched', () => {
    // Typing a file name commits nothing to the store, so the seed cannot depend on a stored query.
    useAppStore.setState({ activeWorktreeId: 'wt-1' })
    useAppStore.getState().updateFileSearchState('wt-1', { active: true, error: 'stale' })
    useAppStore.getState().showRightSidebarSearch({ includePattern: 'src/**' })
    const state = useAppStore.getState().fileSearchStateByWorktree['wt-1']
    expect(state).toMatchObject({
      query: '',
      includePattern: 'src/**',
      seedKind: 'filters',
      seedRequestId: 1,
      error: null,
      results: null,
      active: true
    })
    expect(state?.focusRequestId).toBeUndefined()
  })

  it('seeds Find in Folder on a cold open without covering the tree', () => {
    useAppStore.setState({ activeWorktreeId: 'wt-1' })
    useAppStore.getState().showRightSidebarSearch({ includePattern: 'src/**' })
    const state = useAppStore.getState().fileSearchStateByWorktree['wt-1']
    expect(state).toMatchObject({ seedKind: 'filters', seedRequestId: 1 })
    expect(state?.active).toBeUndefined()
    expect(getExplorerTreeView(useAppStore.getState())).toBe('files')
  })

  it('advances the search revision on every seed, even an identical one after a consume', () => {
    useAppStore.setState({ activeWorktreeId: 'wt-1' })
    const store = useAppStore.getState()
    store.showRightSidebarSearch({ query: 'cart' })
    const first = useAppStore.getState().fileSearchStateByWorktree['wt-1']
    store.consumeFileSearchSeedRequest('wt-1', first?.seedRequestId ?? -1)
    store.showRightSidebarSearch({ query: 'cart' })
    const second = useAppStore.getState().fileSearchStateByWorktree['wt-1']
    // The seed id is reused once consumed; the revision never is.
    expect(second?.seedRequestId).toBe(first?.seedRequestId)
    expect(second?.searchRevision).toBeGreaterThan(first?.searchRevision ?? Infinity)
    store.showRightSidebarSearch()
    expect(useAppStore.getState().fileSearchStateByWorktree['wt-1']?.searchRevision).toBe(
      second?.searchRevision
    )
  })
})

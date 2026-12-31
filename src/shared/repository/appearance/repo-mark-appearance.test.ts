import { describe, expect, it } from 'vitest'
import { repoMarkKey, resolveRepoMarkAppearances } from './repo-mark-appearance'

function repo(id: string, addedAt: number, extra: Record<string, unknown> = {}) {
  return { id, displayName: id, addedAt, badgeColor: '#737373', repoIcon: null, ...extra }
}

const markOf = (
  marks: ReturnType<typeof resolveRepoMarkAppearances>,
  id: string,
  addedAt: number
) => marks.get(repoMarkKey(repo(id, addedAt)))

describe('resolveRepoMarkAppearances', () => {
  it('gives projects without an icon semantic repository marks and real colors, oldest first', () => {
    const marks = resolveRepoMarkAppearances([
      repo('orca-internal', 2),
      repo('orca', 1),
      repo('ops', 3)
    ])
    expect(markOf(marks, 'orca', 1)).toEqual({
      icon: { type: 'lucide', name: 'OrcaRepository' },
      color: '#8b5cf6'
    })
    expect(markOf(marks, 'orca-internal', 2)).toEqual({
      icon: { type: 'lucide', name: 'OrcaRepository' },
      color: '#ec4899'
    })
    expect(markOf(marks, 'ops', 3)).toEqual({
      icon: { type: 'lucide', name: 'OrcaRepository' },
      color: '#ef4444'
    })
  })

  it('uses the folder-project mark for folder projects and preserves explicit letters', () => {
    const marks = resolveRepoMarkAppearances([
      repo('orca', 1),
      repo('folder', 2, { kind: 'folder' }),
      repo('other', 3, { repoIcon: { type: 'letters', text: 'OR' } })
    ])
    expect(markOf(marks, 'orca', 1)?.icon).toEqual({
      type: 'lucide',
      name: 'OrcaRepository'
    })
    expect(markOf(marks, 'folder', 2)?.icon).toEqual({
      type: 'lucide',
      name: 'OrcaWorkspace'
    })
    expect(markOf(marks, 'other', 3)?.icon).toEqual({ type: 'letters', text: 'OR' })
  })

  it('skips colors a sibling picked explicitly, and leaves images out of color groups', () => {
    const avatar = { type: 'image', src: 'https://github.com/acme.png', source: 'github' }
    const marks = resolveRepoMarkAppearances([
      repo('a', 1),
      repo('b', 2, { badgeColor: '#8b5cf6' }),
      repo('c', 3),
      repo('d', 4, { repoIcon: avatar })
    ])
    expect(markOf(marks, 'a', 1)?.color).toBe('#ec4899')
    expect(markOf(marks, 'c', 3)?.color).toBe('#ef4444')
    expect(markOf(marks, 'd', 4)).toEqual({ icon: avatar, color: '#737373' })
  })

  it('never auto-colors icons grey', () => {
    const rocket = { type: 'lucide', name: 'Rocket' }
    const marks = resolveRepoMarkAppearances([repo('b', 2, { repoIcon: rocket })])
    expect(markOf(marks, 'b', 2)).toEqual({ icon: rocket, color: '#8b5cf6' })
  })

  it('shows the letterless home project as a neutral house without using up a color', () => {
    const marks = resolveRepoMarkAppearances([repo('~', 0), repo('orca', 1)])
    expect(markOf(marks, '~', 0)).toEqual({
      icon: { type: 'lucide', name: 'House' },
      color: '#737373'
    })
    expect(markOf(marks, 'orca', 1)?.color).toBe('#8b5cf6')

    const remoteHome = { ...repo('~', 0), executionHostId: 'ssh:box' as const }
    const twoHomes = resolveRepoMarkAppearances([remoteHome, repo('~', 0)])
    expect(twoHomes.get(repoMarkKey(remoteHome))?.color).toBe('#8b5cf6')
  })
})

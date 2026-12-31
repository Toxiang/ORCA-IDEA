import { describe, expect, it } from 'vitest'
import type { GitBranchChangeEntry } from '../../../../../shared/git/diff/git-diff-compare-types'
import { buildGitGraphFileTree } from './git-graph-files-model'

const entry = (path: string): GitBranchChangeEntry =>
  ({ path, status: 'modified' }) as GitBranchChangeEntry

describe('buildGitGraphFileTree', () => {
  it('keeps the top-level module and compacts its single-child folder chain', () => {
    const roots = buildGitGraphFileTree([
      entry('console/src/main/java/com/example/console/SearchFilter.java')
    ])
    expect(roots).toHaveLength(1)
    const module = roots[0]!
    expect(module.kind).toBe('folder')
    if (module.kind !== 'folder') {
      return
    }
    expect(module.name).toBe('console')
    expect(module.children).toHaveLength(1)
    const chain = module.children[0]!
    expect(chain.kind).toBe('folder')
    if (chain.kind !== 'folder') {
      return
    }
    expect(chain.name).toBe('src/main/java/com/example/console')
    expect(chain.id).toBe('console/src/main/java/com/example/console')
    expect(chain.children).toEqual([
      expect.objectContaining({
        kind: 'file',
        name: 'SearchFilter.java',
        entry: expect.objectContaining({
          path: 'console/src/main/java/com/example/console/SearchFilter.java'
        })
      })
    ])
  })

  it('stops compaction at a fork and compacts each child chain independently', () => {
    const roots = buildGitGraphFileTree([
      entry('console/src/main/A.java'),
      entry('console/src/test/B.java')
    ])
    const module = roots[0]!
    if (module.kind !== 'folder') {
      throw new Error('expected module folder')
    }
    const chain = module.children[0]!
    if (chain.kind !== 'folder') {
      throw new Error('expected src folder')
    }
    expect(chain.name).toBe('src')
    expect(chain.children.map((child) => child.name)).toEqual(['main', 'test'])
  })
})

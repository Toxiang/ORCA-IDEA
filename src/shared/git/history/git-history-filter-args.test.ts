import { describe, expect, it } from 'vitest'
import { loadGitHistoryFromExecutor } from './git-history-execution'
import { historyFilterArgs } from './git-history-filter-args'
import { createRealGitHistoryFixture } from './git-history-real-git.test-fixture'

describe('historyFilterArgs', () => {
  it('passes author, date and path filters as bounded literal git log arguments', () => {
    expect(
      historyFilterArgs({
        author: 'Maya (Chen).*',
        since: '2026-12-01T00:00:00.000Z',
        until: '2026-12-31',
        path: 'console\\src\\main'
      })
    ).toEqual({
      args: [
        '--fixed-strings',
        '--author=Maya (Chen).*',
        '--since=2026-12-01T00:00:00.000Z',
        '--until=2026-12-31'
      ],
      path: 'console/src/main'
    })
  })

  it('rejects NUL filters and omits blank filters', () => {
    expect(historyFilterArgs({ author: '  ', path: '  ' })).toEqual({ args: [] })
    expect(() => historyFilterArgs({ author: 'bad\0' })).toThrow('Invalid author filter')
    expect(() => historyFilterArgs({ path: 'bad\0path' })).toThrow('Invalid path filter')
  })

  it('matches author filters as literal text with real git', async () => {
    const fixture = await createRealGitHistoryFixture('orca-history-author-literal-')
    try {
      await fixture.git(['init', '--quiet'], fixture.root)
      await fixture.git(['symbolic-ref', 'HEAD', 'refs/heads/main'], fixture.root)
      await fixture.git(
        [
          '-c',
          'user.name=Maya Chen',
          '-c',
          'user.email=maya@example.test',
          'commit',
          '--allow-empty',
          '--quiet',
          '-m',
          'Maya commit'
        ],
        fixture.root
      )
      await fixture.git(
        [
          '-c',
          'user.name=Lin Wei',
          '-c',
          'user.email=lin@example.test',
          'commit',
          '--allow-empty',
          '--quiet',
          '-m',
          'Lin commit'
        ],
        fixture.root
      )
      const literal = await loadGitHistoryFromExecutor(fixture.git, fixture.root, {
        refs: 'head',
        author: 'Maya Chen'
      })
      expect(literal.items.map((item) => item.subject)).toEqual(['Maya commit'])
      const withRegexChars = await loadGitHistoryFromExecutor(fixture.git, fixture.root, {
        refs: 'head',
        author: 'Maya (Chen)'
      })
      expect(withRegexChars.items).toEqual([])
    } finally {
      await fixture.cleanup()
    }
  })
})

/**
 * Path-disambiguation cases adapted from OpenIDEA src/editor/core/model/tabTitles.test.ts
 * (commit 03407d3e0188576df77c5b1713239637aec97a4a), modified for Orca's workspace-aware
 * relative paths; other cases cover Orca candidate loading and preview range segmentation.
 */
import { describe, expect, it } from 'vitest'
import {
  applyJavaNavigationPreviewUpdates,
  buildJavaClickCandidates,
  hydrateJavaClickCandidatePreviews,
  type JavaNavigationPreviewUpdate
} from './java-navigation-candidates'
import { dedupeJavaDefinitionTargets } from './java-definition-navigation'
import {
  buildJavaNavigationPreview,
  disambiguateJavaNavigationTitles,
  splitJavaNavigationPath
} from './java-navigation-preview'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import type { SemanticNavigationTarget } from './java-semantic-query'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'

function target(filePath: string, line: number, column = 1): SemanticNavigationTarget {
  return {
    filePath,
    relativePath: filePath.replace(/^.*\/repo\//, ''),
    line,
    column,
    endLine: line,
    endColumn: column + 1
  }
}

function fakeCtx(input: {
  worktreePath: string
  readFile: (filePath: string) => Promise<{ content: string; isBinary?: boolean } | null>
  readCache?: Map<string, string>
}): ResolvedEditorNavContext {
  return {
    worktreeId: 'wt',
    worktreePath: input.worktreePath,
    filePath: `${input.worktreePath}/source.java`,
    relativePath: 'source.java',
    runtimeEnvironmentId: null,
    localHost: true,
    readCache: input.readCache ?? new Map(),
    host: {
      readFile: input.readFile,
      searchFiles: async () => ({ files: [], totalMatches: 0, truncated: false }),
      pathsExist: async (paths) => paths.map(() => false)
    }
  }
}

function fakeModel(lineCount: number): Record<string, unknown> {
  return {
    uri: { path: '/repo/source.java' },
    isDisposed: () => false,
    getLineCount: () => lineCount,
    getLineContent: (line: number) => `source line ${line}`
  }
}

function fakeToken() {
  let cancelled = false
  return {
    get isCancellationRequested() {
      return cancelled
    },
    cancel() {
      cancelled = true
    },
    onCancellationRequested: () => ({ dispose() {} })
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('Java navigation candidates', () => {
  it('dedupes with same-file path semantics instead of unconditional lowercase', () => {
    const posix = [
      target('/repo/Foo.java', 1),
      target('/repo/foo.java', 1),
      target('/repo/Foo.java', 1)
    ]
    expect(dedupeJavaDefinitionTargets(posix, '/repo')).toHaveLength(2)
    const windows = [target('C:\\Repo\\Foo.java', 1, 1), target('c:/repo/foo.java', 1, 1)]
    expect(dedupeJavaDefinitionTargets(windows, 'C:\\Repo')).toHaveLength(1)
  })

  it('returns all targets immediately and hydrates unique files with bounded concurrency', async () => {
    const files = Array.from({ length: 6 }, (_, index) => `/repo/File${index}.java`)
    const targets = [
      target('/repo/source.java', 1),
      ...files.flatMap((filePath) => [target(filePath, 2), target(filePath, 4)])
    ]
    const pending = new Map<string, (value: { content: string } | null) => void>()
    let active = 0
    let maxActive = 0
    const reads: string[] = []
    const ctx = fakeCtx({
      worktreePath: '/repo',
      readFile: (filePath) => {
        reads.push(filePath)
        active += 1
        maxActive = Math.max(maxActive, active)
        return new Promise((resolve) => {
          pending.set(filePath, (value) => {
            active -= 1
            resolve(value)
          })
        })
      }
    })
    const token = fakeToken()
    const candidates = buildJavaClickCandidates({
      model: fakeModel(5) as never,
      ctx,
      targets,
      symbolName: 'Foo',
      token: token as never
    })
    expect(candidates).toHaveLength(13)
    expect(reads).toHaveLength(0)
    expect(candidates[0]?.previewStatus).toBe('loaded')
    expect(candidates.slice(1).every((candidate) => candidate.previewStatus === 'pending')).toBe(
      true
    )

    const updates: JavaNavigationPreviewUpdate[] = []
    const hydration = hydrateJavaClickCandidatePreviews({
      ctx,
      candidates,
      symbolName: 'Foo',
      token: token as never,
      onUpdates: (next) => updates.push(...next)
    })
    await flush()
    expect(active).toBe(4)
    expect(reads).toHaveLength(4)
    while (pending.size > 0) {
      const entry = pending.entries().next().value
      if (!entry) {
        break
      }
      pending.delete(entry[0])
      entry[1]({ content: 'line 1\nline 2\nline 3\nline 4\nline 5' })
      await flush()
    }
    await hydration
    expect(maxActive).toBe(4)
    expect(reads).toHaveLength(6)
    expect(new Set(reads).size).toBe(6)
    expect(updates).toHaveLength(12)
    const merged = updates.reduce(
      (current, update) => applyJavaNavigationPreviewUpdates(current, [update]) ?? current,
      candidates
    )
    expect(merged.filter((candidate) => candidate.previewStatus === 'loaded')).toHaveLength(13)
    expect(
      merged.find((candidate) => candidate.filePath === '/repo/File5.java' && candidate.line === 4)
        ?.lineText
    ).toBe('line 4')

    let cancelUpdates = 0
    const cancelToken = fakeToken()
    const cancelCtx = fakeCtx({
      worktreePath: '/repo',
      readFile: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ content: 'late' }), 5)
        })
    })
    const cancelCandidates = buildJavaClickCandidates({
      model: fakeModel(5) as never,
      ctx: cancelCtx,
      targets: [target('/repo/Late.java', 1)],
      symbolName: 'Foo',
      token: cancelToken as never
    })
    const cancelHydration = hydrateJavaClickCandidatePreviews({
      ctx: cancelCtx,
      candidates: cancelCandidates,
      symbolName: 'Foo',
      token: cancelToken as never,
      onUpdates: () => {
        cancelUpdates += 1
      }
    })
    cancelToken.cancel()
    await cancelHydration
    expect(cancelUpdates).toBe(0)
  })

  it('reuses cached files per file and skips/removes oversized cache entries', async () => {
    const readCache = new Map<string, string>([
      ['/repo/Cached.java', 'line 1\nline 2\nline 3\nline 4\nline 5'],
      ['/repo/Huge.java', 'x'.repeat(MAX_PARSE_BYTES + 1)]
    ])
    let hostReads = 0
    const ctx = fakeCtx({
      worktreePath: '/repo',
      readCache,
      readFile: async () => {
        hostReads += 1
        return { content: 'unexpected' }
      }
    })
    const token = fakeToken()
    const candidates = buildJavaClickCandidates({
      model: fakeModel(5) as never,
      ctx,
      targets: [
        target('/repo/Cached.java', 2),
        target('/repo/Cached.java', 4),
        target('/repo/Huge.java', 1)
      ],
      symbolName: 'Foo',
      token: token as never
    })
    const updates: JavaNavigationPreviewUpdate[] = []
    await hydrateJavaClickCandidatePreviews({
      ctx,
      candidates,
      symbolName: 'Foo',
      token: token as never,
      onUpdates: (next) => updates.push(...next)
    })
    expect(hostReads).toBe(0)
    expect(updates).toHaveLength(3)
    expect(updates.filter((update) => update.id.includes('Cached.java'))).toHaveLength(2)
    expect(updates.find((update) => update.id.includes('Cached.java'))?.lineText).toBe('line 2')
    expect(updates.find((update) => update.id.includes('Huge.java'))?.previewStatus).toBe(
      'unavailable'
    )
    expect(readCache.has('/repo/Huge.java')).toBe(false)
  })

  it('disambiguates same-name files with unique parents, suffixes and full-path fallback', () => {
    const unique = disambiguateJavaNavigationTitles(
      ['crates/ide-lsp/src/lib.rs', 'crates/ide-vcs/src/lib.rs', 'src/main.rs'],
      { worktreePath: '/repo' }
    )
    expect(unique.get('crates/ide-lsp/src/lib.rs')).toBe('ide-lsp')
    expect(unique.get('crates/ide-vcs/src/lib.rs')).toBe('ide-vcs')
    expect(unique.has('src/main.rs')).toBe(false)

    const suffix = disambiguateJavaNavigationTitles(['r/a/b/f.ts', 'r/c/b/f.ts', 'r/a/d/f.ts'], {
      worktreePath: '/repo'
    })
    expect(suffix.get('r/a/b/f.ts')).toBe('a/b')
    expect(suffix.get('r/c/b/f.ts')).toBe('c')
    expect(suffix.get('r/a/d/f.ts')).toBe('d')

    const shared = disambiguateJavaNavigationTitles(
      [
        'app/src/main/java/com/example/shared/prod/shared/Helper.java',
        'app/src/main/java/com/example/shared/shared/prod/Helper.java',
        'app/src/main/java/com/example/shared/test/shared/Helper.java'
      ],
      { worktreePath: '/repo' }
    )
    expect(shared.get('app/src/main/java/com/example/shared/prod/shared/Helper.java')).toBe(
      'prod/shared'
    )
    expect(shared.get('app/src/main/java/com/example/shared/shared/prod/Helper.java')).toBe(
      'shared/prod'
    )
    expect(shared.get('app/src/main/java/com/example/shared/test/shared/Helper.java')).toBe('test')
  })

  it('dedupes files workspace-aware and keeps POSIX case-sensitive directories distinct', () => {
    const repeated = disambiguateJavaNavigationTitles(
      ['app/a/Service.java', 'app/a/Service.java', 'app/b/Service.java'],
      { worktreePath: '/repo' }
    )
    expect(repeated.size).toBe(2)
    expect(repeated.get('app/a/Service.java')).toBe('a')
    expect(repeated.get('app/b/Service.java')).toBe('b')

    const posix = disambiguateJavaNavigationTitles(['a/File.java', 'A/File.java'], {
      worktreePath: '/repo'
    })
    expect(posix.get('a/File.java')).toBe('a')
    expect(posix.get('A/File.java')).toBe('A')

    const windows = disambiguateJavaNavigationTitles(['a\\File.java', 'A/File.java'], {
      worktreePath: 'C:\\repo'
    })
    expect(windows.size).toBe(0)

    expect(splitJavaNavigationPath('dir\\Foo.java', 'C:\\repo').fileName).toBe('Foo.java')
    expect(splitJavaNavigationPath('dir\\Foo.java', '/repo').fileName).toBe('dir\\Foo.java')
    expect(splitJavaNavigationPath('/repo/dir/Foo.java', '/repo').fileName).toBe('Foo.java')
  })

  it('highlights the exact target range while trimming preview context', () => {
    const line = '  import com.example.payment.PaymentService;'
    const preview = buildJavaNavigationPreview(line, {
      line: 4,
      column: 10,
      endLine: 4,
      endColumn: 44,
      symbolName: 'PaymentService'
    })
    expect(preview.prefix).toBe('import ')
    expect(preview.match).toBe('com.example.payment.PaymentService')
    expect(preview.suffix).toBe(';')

    const longPrefix = 'x'.repeat(60)
    const ranged = buildJavaNavigationPreview(`${longPrefix}targetSuffix`, {
      line: 1,
      column: 61,
      endLine: 1,
      endColumn: 67,
      symbolName: 'target'
    })
    expect(ranged.match).toBe('target')
    expect(ranged.suffix).toBe('Suffix')
    expect(ranged.prefix.startsWith('…')).toBe(true)
  })
})

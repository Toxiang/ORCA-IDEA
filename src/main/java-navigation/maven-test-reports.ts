import { open, readdir, realpath } from 'node:fs/promises'
import path from 'node:path'
import type { MavenBuild } from '../../shared/java-navigation/java-workspace'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'

type Totals = NonNullable<MavenBuild['tests']>

async function readSuite(file: string, since: number): Promise<Totals | undefined> {
  const handle = await open(file, 'r')
  try {
    const stats = await handle.stat()
    if (!stats.isFile() || stats.mtimeMs < since) {
      return
    }
    // Surefire and Failsafe place suite counts before properties and captured output.
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(8192))
    const header = /<testsuite\s+([^>]+)>/.exec(buffer.toString('utf8', 0, bytesRead))?.[1]
    if (!header) {
      return
    }
    const counts = new Map<string, number>()
    for (const m of header.matchAll(/(?:^|\s)(tests|errors|failures|skipped)=["'](\d{1,9})["']/g)) {
      counts.set(m[1], Number(m[2]))
    }
    const total = counts.get('tests')
    const failed = (counts.get('failures') ?? 0) + (counts.get('errors') ?? 0)
    const skipped = counts.get('skipped') ?? 0
    if (total !== undefined && total >= failed + skipped) {
      return { total, failed, skipped }
    }
    return undefined
  } finally {
    await handle.close()
  }
}

export async function mavenTestReports(
  root: string,
  poms: string[],
  since: number
): Promise<MavenBuild['tests']> {
  const totals = { total: 0, failed: 0, skipped: 0 }
  const seen = new Set<string>()
  let remaining = 4096
  for (const pom of poms.slice(0, 256)) {
    const target = path.resolve(root, path.dirname(pom), 'target')
    if (!isStrictlyInsideCanonicalRoot(root, target)) {
      continue
    }
    for (const name of ['surefire-reports', 'failsafe-reports']) {
      const dir = await realpath(path.join(target, name)).catch(() => null)
      if (!dir || !isStrictlyInsideCanonicalRoot(root, dir) || seen.has(dir)) {
        continue
      }
      seen.add(dir)
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        if (!entry.isFile() || !/^TEST-.*\.xml$/.test(entry.name)) {
          continue
        }
        if (--remaining < 0) {
          return
        }
        const suite = await readSuite(path.join(dir, entry.name), since).catch(() => null)
        if (suite) {
          totals.total += suite.total
          totals.failed += suite.failed
          totals.skipped += suite.skipped
        }
      }
    }
  }
  return totals.total ? totals : undefined
}

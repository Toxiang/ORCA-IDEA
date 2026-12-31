import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  JavaCoverageFile,
  JavaCoverageLine,
  JavaCoverageReport
} from '../../shared/java-navigation/java-run'
import { checkedPom } from './maven-environment'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import { parseJacocoXml, type RawJacocoSource } from './java-coverage-xml'

// JaCoCo XML ingestion adapted from OpenIDEA crates/ide-coverage/src/jacoco.rs
// (commit 42b7f490f449a16df17034fa5a5eb87ce358fa0b; Apache-2.0, resources/licenses/openidea).
const JACOCO_SOURCE_LANGS = ['java', 'kotlin', 'groovy', 'scala'] as const
const MAX_REPORT_BYTES = 32 * 1024 * 1024
const MAX_COVERAGE_FILES = 500

type ModuleSources = { roots: string[] }

async function moduleSourceRoots(
  root: string,
  moduleDir: string,
  cache: Map<string, ModuleSources>
): Promise<ModuleSources> {
  const cached = cache.get(moduleDir)
  if (cached) {
    return cached
  }
  const srcDir = path.join(moduleDir, 'src')
  const sets = (await readdir(srcDir, { withFileTypes: true }).catch(() => [])).filter((entry) =>
    entry.isDirectory()
  )
  sets.sort((a, b) => {
    if (a.name === 'main') {
      return b.name === 'main' ? 0 : -1
    }
    if (b.name === 'main') {
      return 1
    }
    return a.name.localeCompare(b.name)
  })
  const roots: string[] = []
  for (const set of sets) {
    for (const lang of JACOCO_SOURCE_LANGS) {
      const candidate = path.join(srcDir, set.name, lang)
      const real = await realpath(candidate).catch(() => null)
      if (!real || !isStrictlyInsideCanonicalRoot(root, real)) {
        continue
      }
      if ((await stat(real).catch(() => null))?.isDirectory()) {
        roots.push(real)
      }
    }
  }
  const value = { roots }
  cache.set(moduleDir, value)
  return value
}

async function locateSource(
  root: string,
  moduleDir: string,
  sources: RawJacocoSource,
  cache: Map<string, ModuleSources>
): Promise<string | null> {
  if (
    !sources.name ||
    sources.name === '.' ||
    sources.name === '..' ||
    path.basename(sources.name) !== sources.name ||
    sources.name.includes('/') ||
    sources.name.includes('\\')
  ) {
    return null
  }
  const packageSegments = sources.packageName.split('/').filter(Boolean)
  if (
    packageSegments.some(
      (segment) =>
        segment === '.' || segment === '..' || segment.includes('\\') || segment.includes(':')
    )
  ) {
    return null
  }
  const relative = path.join(...packageSegments, sources.name)
  for (const sourceRoot of (await moduleSourceRoots(root, moduleDir, cache)).roots) {
    const candidate = path.resolve(sourceRoot, relative)
    const nested = path.relative(sourceRoot, candidate)
    if (!nested || nested.startsWith('..') || path.isAbsolute(nested)) {
      continue
    }
    const real = await realpath(candidate).catch(() => null)
    if (!real || !isStrictlyInsideCanonicalRoot(root, real)) {
      continue
    }
    if ((await stat(real).catch(() => null))?.isFile()) {
      return real
    }
  }
  return null
}

function toPosixRelative(root: string, file: string): string {
  return path.relative(root, file).split(path.sep).join('/')
}

function mergeLine(previous: JavaCoverageLine, next: JavaCoverageLine): JavaCoverageLine {
  return {
    line: next.line,
    coveredInstructions: Math.min(
      0xffffffff,
      previous.coveredInstructions + next.coveredInstructions
    ),
    branchesTotal: Math.max(previous.branchesTotal, next.branchesTotal),
    branchesCovered: Math.max(previous.branchesCovered, next.branchesCovered)
  }
}

type FileAccumulator = {
  relativePath: string
  sourceMtimeMs: number
  sourceSize: number
  lines: Map<number, JavaCoverageLine>
}

export type JavaCoverageCollection = {
  found: boolean
  report?: JavaCoverageReport
  error?: string
  unmappedFiles?: number
}

export async function collectJavaCoverageReport(
  root: string,
  modulePoms: readonly string[],
  since: number
): Promise<JavaCoverageCollection> {
  const sourcesCache = new Map<string, ModuleSources>()
  const accumulators = new Map<string, FileAccumulator>()
  let found = false
  let unmapped = 0
  let remainingBytes = MAX_REPORT_BYTES
  const moduleDirs: string[] = []
  const seenDirs = new Set<string>()
  for (const pom of modulePoms.slice(0, 256)) {
    const resolved = await checkedPom(root, pom).catch(() => null)
    if (!resolved) {
      continue
    }
    const moduleDir = path.dirname(resolved)
    if (!seenDirs.has(moduleDir)) {
      seenDirs.add(moduleDir)
      moduleDirs.push(moduleDir)
    }
  }
  for (const moduleDir of moduleDirs) {
    const reportPath = path.join(moduleDir, 'target', 'site', 'jacoco', 'jacoco.xml')
    const reportReal = await realpath(reportPath).catch(() => null)
    if (!reportReal || !isStrictlyInsideCanonicalRoot(root, reportReal)) {
      continue
    }
    const reportStat = await stat(reportReal).catch(() => null)
    if (!reportStat?.isFile() || reportStat.mtimeMs < since) {
      continue
    }
    if (reportStat.size > remainingBytes) {
      return { found: true, error: 'JaCoCo coverage report is too large' }
    }
    remainingBytes -= reportStat.size
    found = true
    const xml = await readFile(reportReal, 'utf8').catch((error: unknown) => {
      throw new Error(error instanceof Error ? error.message : String(error))
    })
    for (const raw of parseJacocoXml(xml)) {
      const source = await locateSource(root, moduleDir, raw, sourcesCache)
      if (!source) {
        unmapped += 1
        continue
      }
      const relativePath = toPosixRelative(root, source)
      let accumulator = accumulators.get(relativePath)
      if (!accumulator) {
        if (accumulators.size >= MAX_COVERAGE_FILES) {
          continue
        }
        const sourceStat = await stat(source).catch(() => null)
        if (!sourceStat?.isFile()) {
          unmapped += 1
          continue
        }
        accumulator = {
          relativePath,
          sourceMtimeMs: sourceStat.mtimeMs,
          sourceSize: sourceStat.size,
          lines: new Map()
        }
        accumulators.set(relativePath, accumulator)
      }
      for (const line of raw.lines) {
        const previous = accumulator.lines.get(line.line)
        accumulator.lines.set(line.line, previous ? mergeLine(previous, line) : line)
      }
    }
  }
  if (!found) {
    return { found: false }
  }
  const files: JavaCoverageFile[] = [...accumulators.values()]
    .map((accumulator) => {
      const lines = [...accumulator.lines.values()].sort((a, b) => a.line - b.line)
      return {
        relativePath: accumulator.relativePath,
        sourceMtimeMs: accumulator.sourceMtimeMs,
        sourceSize: accumulator.sourceSize,
        lines,
        linesTotal: lines.length,
        linesCovered: lines.filter((line) => line.coveredInstructions > 0).length,
        branchesTotal: lines.reduce((sum, line) => sum + line.branchesTotal, 0),
        branchesCovered: lines.reduce((sum, line) => sum + line.branchesCovered, 0)
      }
    })
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
  const report: JavaCoverageReport = {
    runner: 'JaCoCo',
    generatedAt: Date.now(),
    hasBranches: files.some((file) => file.branchesTotal > 0),
    totals: {
      linesTotal: files.reduce((sum, file) => sum + file.linesTotal, 0),
      linesCovered: files.reduce((sum, file) => sum + file.linesCovered, 0),
      branchesTotal: files.reduce((sum, file) => sum + file.branchesTotal, 0),
      branchesCovered: files.reduce((sum, file) => sum + file.branchesCovered, 0)
    },
    files,
    ...(unmapped > 0 ? { unmappedFiles: unmapped } : {})
  }
  return { found: true, report, ...(unmapped > 0 ? { unmappedFiles: unmapped } : {}) }
}

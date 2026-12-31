import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { comparableLocalPath } from './java-navigation-workspace'
import type { JdtlsProcess } from './jdtls-lsp-client'

const excluded = new Set(['node_modules', 'target', 'build', 'bin', 'out'])
const MAX_DIRECTORIES = 1600
const MAX_SAMPLES = 32

type SourceSample = { symbol: string; file: string; uri: string; source: string }

export async function projectSamples(
  root: string,
  isCanceled: () => boolean
): Promise<SourceSample[]> {
  const queue = [{ dir: root, source: '' }]
  const samples = new Map<string, SourceSample>()
  for (let i = 0; i < queue.length && samples.size < MAX_SAMPLES && !isCanceled(); i++) {
    const { dir, source } = queue[i]
    if (source && samples.has(source)) {
      continue
    }
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) {
        continue
      }
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (queue.length >= MAX_DIRECTORIES || excluded.has(entry.name)) {
          continue
        }
        const javaRoot = entry.name === 'java' && path.basename(path.dirname(dir)) === 'src'
        queue.push({ dir: file, source: javaRoot ? file : source })
      } else if (entry.isFile() && /^[\p{L}_$][\p{L}\p{N}_$]*\.java$/u.test(entry.name)) {
        const key = source || root
        if (!samples.has(key)) {
          samples.set(key, {
            symbol: path.basename(entry.name, '.java'),
            file: comparableLocalPath(file),
            uri: pathToFileURL(file).href,
            source: path.relative(root, key) || '.'
          })
        }
      }
    }
  }
  return [...samples.values()]
}

function matches(item: unknown, sample: SourceSample): boolean {
  const uri = (item as { location?: { uri?: unknown } } | null)?.location?.uri
  if (typeof uri !== 'string' || !uri.startsWith('file:')) {
    return false
  }
  try {
    return comparableLocalPath(fileURLToPath(uri)) === sample.file
  } catch {
    return false
  }
}

export async function verifyProjectIndex(
  client: JdtlsProcess,
  samples: SourceSample[],
  isCanceled: () => boolean,
  importProblem: () => string | undefined
) {
  const missing = new Set(samples)
  // The first symbol request waits for JDT to index dependency jars on a cold workspace.
  const deadline = Date.now() + 60000
  let firstQuery = true
  let retryUntil = deadline
  while (missing.size && Date.now() < retryUntil && !isCanceled()) {
    for (const sample of missing) {
      if (isCanceled() || Date.now() >= retryUntil) {
        break
      }
      const result = await client
        .request(
          'workspace/symbol',
          { query: sample.symbol },
          { timeoutMs: Math.min(firstQuery ? 45000 : 5000, retryUntil - Date.now()) }
        )
        .catch(() => null)
      if (firstQuery) {
        firstQuery = false
        retryUntil = Math.min(deadline, Date.now() + 15000)
      }
      if (Array.isArray(result) && result.some((item) => matches(item, sample))) {
        missing.delete(sample)
      }
    }
    if (importProblem()) {
      break
    }
    if (missing.size && !isCanceled()) {
      await new Promise((resolve) => setTimeout(resolve, 600))
    }
  }
  const problem = importProblem()
  const progress = samples.length
    ? `已抽查源码目录，匹配 ${samples.length - missing.size}/${samples.length}`
    : '未找到可抽查的 Java 源文件'
  const detail =
    problem ||
    (missing.size
      ? `未匹配 ${[...missing]
          .slice(0, 3)
          .map((sample) => sample.source)
          .join('、')}`
      : '')
  return {
    reason: detail || !samples.length ? 'partial-index' : 'imported',
    detail: detail ? `${progress}。 ${detail}。请检查 Maven 配置并刷新项目` : progress
  }
}

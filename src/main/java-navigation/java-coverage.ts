import { mkdtemp, realpath, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type {
  JavaCoverageCheckRequest,
  JavaCoverageCheckResult
} from '../../shared/java-navigation/java-run'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'

export { collectJavaCoverageReport, type JavaCoverageCollection } from './java-coverage-report'

export const JACOCO_PLUGIN_VERSION = '0.8.10'
const JACOCO_PLUGIN = `org.jacoco:jacoco-maven-plugin:${JACOCO_PLUGIN_VERSION}`
const MAX_CHECK_FILES = 500
const MAX_CHECK_RESPONSE = 500

/** Agent output goes to an ASCII temp path per run and per module; project paths may contain spaces or CJK. */
export async function createJacocoRunDirectory(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'orca-jacoco-'))
}

export function jacocoJUnitGoals(test: string, execDirectory: string): string {
  const destFile = `${execDirectory.replaceAll('\\', '/')}/\${project.artifactId}.exec`
  return [
    `${JACOCO_PLUGIN}:prepare-agent`,
    'test',
    `-Dsurefire.failIfNoSpecifiedTests=false`,
    `-DskipTests=false`,
    `-Dtest=${test}`,
    `-Dmaven.test.failure.ignore=true`,
    `-Djacoco.append=false`,
    `-Djacoco.destFile=${destFile}`,
    `-Djacoco.dataFile=${destFile}`,
    `${JACOCO_PLUGIN}:report`
  ].join(' ')
}

export function isJacocoMissingOutput(output: string): boolean {
  return (
    /org\.jacoco:jacoco-maven-plugin|jacoco-maven-plugin/i.test(output) &&
    /(?:could not be resolved|could not resolve dependencies|could not find artifact|offline mode|cannot access .* in offline mode|no plugin found|failed to read artifact descriptor|not found in central|non-resolvable)/i.test(
      output
    )
  )
}

export function jacocoErrorDetail(output: string): string {
  return (
    output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(
        (line) =>
          /jacoco|org\.jacoco/i.test(line) &&
          /error|could not|offline|resolve|plugin|not found/i.test(line)
      )
      ?.slice(0, 320) ?? ''
  )
}

export async function checkJavaCoverage(
  root: string,
  files: JavaCoverageCheckRequest['files']
): Promise<JavaCoverageCheckResult> {
  const changed: string[] = []
  const missing: string[] = []
  for (const file of files.slice(0, MAX_CHECK_FILES)) {
    const relativePath = file.relativePath.replaceAll('\\', '/')
    const segments = relativePath.split('/')
    if (
      !relativePath ||
      relativePath.startsWith('/') ||
      /^[a-zA-Z]:/.test(relativePath) ||
      segments.some((segment) => segment === '' || segment === '.' || segment === '..')
    ) {
      if (missing.length < MAX_CHECK_RESPONSE) {
        missing.push(relativePath)
      }
      continue
    }
    const candidate = path.resolve(root, ...segments)
    const real = await realpath(candidate).catch(() => null)
    if (!real || !isStrictlyInsideCanonicalRoot(root, real)) {
      if (missing.length < MAX_CHECK_RESPONSE) {
        missing.push(relativePath)
      }
      continue
    }
    const info = await stat(real).catch(() => null)
    if (!info?.isFile()) {
      if (missing.length < MAX_CHECK_RESPONSE) {
        missing.push(relativePath)
      }
      continue
    }
    if (info.mtimeMs !== file.mtimeMs || info.size !== file.size) {
      if (changed.length < MAX_CHECK_RESPONSE) {
        changed.push(relativePath)
      }
    }
  }
  return { stale: changed.length > 0 || missing.length > 0, changed, missing }
}

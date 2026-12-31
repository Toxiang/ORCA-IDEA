import { readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  JavaCoverageNotice,
  JavaCoverageReport,
  JavaLaunch,
  JavaTestResult
} from '../../shared/java-navigation/java-run'
import type { MavenBuild } from '../../shared/java-navigation/java-workspace'
import type { MavenTasks } from './maven-tasks'
import { checkedPom } from './maven-environment'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import {
  collectJavaCoverageReport,
  createJacocoRunDirectory,
  isJacocoMissingOutput,
  jacocoErrorDetail,
  jacocoJUnitGoals,
  type JavaCoverageCollection
} from './java-coverage'

function xmlValue(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#xA;|&#10;/gi, '\n')
    .replace(/&amp;/g, '&')
}

async function results(root: string, pom: string, since: number) {
  const directory = path.resolve(
    path.dirname(await checkedPom(root, pom)),
    'target/surefire-reports'
  )
  const reports = await realpath(directory).catch(() => null)
  const cases: JavaTestResult[] = []
  if (!reports || !isStrictlyInsideCanonicalRoot(root, reports)) {
    return cases
  }
  let remaining = 32 * 1024 * 1024
  for (const entry of await readdir(reports, { withFileTypes: true })) {
    if (!entry.isFile() || !/^TEST-.*\.xml$/.test(entry.name)) {
      continue
    }
    const file = path.join(reports, entry.name)
    const info = await stat(file)
    if (info.mtimeMs < since || info.size > remaining) {
      continue
    }
    remaining -= info.size
    const xml = (await readFile(file, 'utf8')).replace(
      /<!\[CDATA\[([\s\S]*?)\]\]>/g,
      (_block, body: string) => body.replaceAll('<', '&lt;')
    )
    for (const match of xml.matchAll(/<testcase\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const suite = xmlValue(/\bclassname="([^"]+)"/.exec(match[1])?.[1] ?? entry.name)
      const name = xmlValue(/\bname="([^"]+)"/.exec(match[1])?.[1] ?? '?')
      const body = match[2] ?? ''
      const failure = /<(?:failure|error)\b([^>]*)>/.exec(body)
      const state = failure ? 'failed' : /<skipped\b/.test(body) ? 'skipped' : 'passed'
      const detail = failure
        ? xmlValue((/\bmessage="([^"]+)"/.exec(failure[1])?.[1] ?? failure[1]).slice(0, 1024))
        : undefined
      const frame =
        failure &&
        [
          ...xmlValue(body).matchAll(
            /\bat\s+([\p{L}\p{N}_.]+)(?:\$[^.(]+)?\.[^.(]+\(([^():/\\]+\.java):(\d+)\)/gu
          )
        ].find((match) => match[1] === suite.split('$')[0])
      const source =
        frame && `${frame[1].split('.').pop()}.java` === frame[2]
          ? {
              relativePath: path.posix.join(
                path.posix.dirname(pom),
                'src/test/java',
                `${frame[1].replaceAll('.', '/')}.java`
              ),
              line: Number(frame[3])
            }
          : undefined
      cases.push({ suite, name, state, detail, source })
      if (cases.length >= 2000) {
        return cases
      }
    }
  }
  return cases
}

export async function runJUnit(
  root: string,
  req: JavaLaunch,
  tasks: MavenTasks,
  notify: (build: MavenBuild) => void,
  port?: number
): Promise<{
  build: MavenBuild
  tests: JavaTestResult[]
  coverage?: JavaCoverageReport
  coverageNotice?: JavaCoverageNotice
  coverageDetail?: string
}> {
  const test = req.launch.test?.trim()
  if (
    !test ||
    test.length > 1500 ||
    test
      .split(',')
      .some((entry) => !/^[\p{L}_][\p{L}\p{N}_.]*(?:#[\p{L}_][\p{L}\p{N}_]*)?$/u.test(entry))
  ) {
    throw new Error('请填写测试类或 类名#方法名')
  }
  const run = (goals: string) =>
    tasks.run(
      root,
      {
        ...req,
        pom: req.launch.pom,
        alsoMake: true,
        config: { ...req.config, skipTests: false },
        goals
      },
      notify,
      port
    )
  const normalGoals = `test -Dsurefire.failIfNoSpecifiedTests=false -DskipTests=false -Dtest=${test}`
  const coverageRequested = req.launch.coverage === true && !req.debug
  if (!coverageRequested) {
    const build = await run(normalGoals)
    const tests = await results(root, req.launch.pom, build.startedAt)
    return { build, tests }
  }
  const execDirectory = await createJacocoRunDirectory()
  try {
    let build = await run(jacocoJUnitGoals(test, execDirectory))
    if (build.status === 'failed' && isJacocoMissingOutput(build.output)) {
      const detail = jacocoErrorDetail(build.output)
      const fallback = await run(normalGoals)
      const tests = await results(root, req.launch.pom, fallback.startedAt)
      return {
        build: fallback,
        tests,
        coverageNotice: 'tool-missing',
        ...(detail ? { coverageDetail: detail } : {})
      }
    }
    const tests = await results(root, req.launch.pom, build.startedAt)
    if (!tests.length) {
      return {
        build,
        tests,
        coverageNotice: build.status === 'success' ? 'no-tests' : 'report-missing'
      }
    }
    const collected: JavaCoverageCollection = await collectJavaCoverageReport(
      root,
      req.modulePoms,
      build.startedAt
    ).catch((error: unknown): JavaCoverageCollection => ({
      found: true,
      error: error instanceof Error ? error.message : String(error)
    }))
    if (collected.error) {
      return {
        build,
        tests,
        coverageNotice: 'parse-failed',
        coverageDetail: collected.error
      }
    }
    if (collected.report) {
      return { build, tests, coverage: collected.report }
    }
    return {
      build,
      tests,
      coverageNotice: tests.some((testResult) => testResult.state === 'failed')
        ? 'tests-failed'
        : 'report-missing'
    }
  } finally {
    await rm(execDirectory, { recursive: true, force: true }).catch(() => undefined)
  }
}

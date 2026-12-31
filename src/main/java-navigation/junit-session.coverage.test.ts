import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { JavaLaunch } from '../../shared/java-navigation/java-run'
import type { MavenBuild } from '../../shared/java-navigation/java-workspace'
import type { MavenTasks } from './maven-tasks'
import { runJUnit } from './junit-session'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

async function tempRoot(): Promise<string> {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'orca-junit-coverage-')))
  roots.push(root)
  await writeFile(path.join(root, 'pom.xml'), '<project/>')
  await mkdir(path.join(root, 'target', 'surefire-reports'), { recursive: true })
  return root
}

function request(coverage: boolean): JavaLaunch {
  return {
    worktreeId: 'wt-1',
    projectRoot: 'C:/project',
    executionHostId: 'local',
    id: 'run-1',
    debug: false,
    profile: 'junit',
    rule: { mode: 'off', name: '' },
    launch: {
      kind: 'junit',
      pom: 'pom.xml',
      profiles: '',
      vmArgs: '',
      args: '',
      test: 'example.OrderServiceTest',
      coverage
    },
    reactor: 'pom.xml',
    modulePoms: ['pom.xml'],
    breakpoints: [],
    config: {
      mode: 'java',
      javaHome: '',
      mavenSource: 'auto',
      mavenHome: '',
      settingsFile: '',
      localRepository: '',
      pom: '',
      profiles: [],
      offline: false,
      skipTests: false,
      updateSnapshots: false
    }
  }
}

function build(status: MavenBuild['status'], output: string, startedAt: number): MavenBuild {
  return {
    id: 'run-1',
    status,
    command: 'mvn',
    output,
    problems: [],
    startedAt,
    endedAt: startedAt + 10,
    exitCode: status === 'success' ? 0 : 1
  }
}

async function writePassingTestReport(root: string): Promise<void> {
  await writeFile(
    path.join(root, 'target', 'surefire-reports', 'TEST-example.OrderServiceTest.xml'),
    '<testsuite name="example.OrderServiceTest" tests="1"><testcase classname="example.OrderServiceTest" name="premiumOrder"/></testsuite>'
  )
}

it('keeps ordinary JUnit runs free of JaCoCo goals', async () => {
  const root = await tempRoot()
  const calls: string[] = []
  const tasks = {
    run: vi.fn(async (_root: string, req: { goals: string }) => {
      calls.push(req.goals)
      await writePassingTestReport(root)
      return build('success', 'BUILD SUCCESS', 1)
    })
  } as unknown as MavenTasks
  const result = await runJUnit(root, request(false), tasks, () => {})
  expect(calls).toEqual([
    'test -Dsurefire.failIfNoSpecifiedTests=false -DskipTests=false -Dtest=example.OrderServiceTest'
  ])
  expect(result.tests).toHaveLength(1)
  expect(result.coverage).toBeUndefined()
  expect(result.coverageNotice).toBeUndefined()
})

it('runs JaCoCo when coverage is requested and reads the generated report', async () => {
  const root = await tempRoot()
  const calls: string[] = []
  await mkdir(path.join(root, 'src', 'main', 'java', 'com', 'example'), { recursive: true })
  await writeFile(
    path.join(root, 'src', 'main', 'java', 'com', 'example', 'Service.java'),
    'class Service {}\n'
  )
  await mkdir(path.join(root, 'target', 'site', 'jacoco'), { recursive: true })
  await writeFile(
    path.join(root, 'target', 'site', 'jacoco', 'jacoco.xml'),
    '<report name="app"><package name="com/example"><sourcefile name="Service.java"><line nr="1" mi="0" ci="1" mb="0" cb="0"/></sourcefile></package></report>'
  )
  const tasks = {
    run: vi.fn(async (_root: string, req: { goals: string }) => {
      calls.push(req.goals)
      await writePassingTestReport(root)
      return build('success', 'BUILD SUCCESS', 1)
    })
  } as unknown as MavenTasks
  const result = await runJUnit(root, request(true), tasks, () => {})
  expect(calls[0]).toContain('org.jacoco:jacoco-maven-plugin:0.8.10:prepare-agent test')
  expect(calls[0]).toContain('org.jacoco:jacoco-maven-plugin:0.8.10:report')
  expect(calls[0]).toContain('-Djacoco.append=false')
  expect(calls[0]).toContain('-Djacoco.destFile=')
  expect(calls[0]).toContain('${project.artifactId}.exec')
  expect(calls[0]).toContain('-Djacoco.dataFile=')
  expect(result.coverage?.files[0]?.relativePath).toBe('src/main/java/com/example/Service.java')
  expect(result.coverageNotice).toBeUndefined()
})

it('isolates each coverage run in a fresh ASCII temp directory and removes it afterwards', async () => {
  const root = await tempRoot()
  const calls: string[] = []
  const tasks = {
    run: vi.fn(async (_root: string, req: { goals: string }) => {
      calls.push(req.goals)
      await writePassingTestReport(root)
      return build('success', 'BUILD SUCCESS', 1)
    })
  } as unknown as MavenTasks
  await runJUnit(root, request(true), tasks, () => {})
  await runJUnit(root, request(true), tasks, () => {})
  const dirs = calls.map(
    (goals) => /-Djacoco\.destFile=([^ ]+)\/\$\{project\.artifactId\}\.exec/.exec(goals)?.[1]
  )
  expect(dirs[0]).toBeTruthy()
  expect(dirs[1]).toBeTruthy()
  expect(dirs[0]).not.toBe(dirs[1])
  expect(existsSync(dirs[0]!)).toBe(false)
  expect(existsSync(dirs[1]!)).toBe(false)
})

it('hints missing JaCoCo and falls back to an ordinary test run', async () => {
  const root = await tempRoot()
  const calls: string[] = []
  const tasks = {
    run: vi.fn(async (_root: string, req: { goals: string }) => {
      calls.push(req.goals)
      if (calls.length === 1) {
        return build(
          'failed',
          '[ERROR] Plugin org.jacoco:jacoco-maven-plugin:0.8.10 or one of its dependencies could not be resolved: Cannot access central in offline mode',
          1
        )
      }
      await writePassingTestReport(root)
      return build('success', 'BUILD SUCCESS', 1)
    })
  } as unknown as MavenTasks
  const result = await runJUnit(root, request(true), tasks, () => {})
  expect(calls).toHaveLength(2)
  expect(calls[0]).toContain('jacoco-maven-plugin')
  expect(calls[1]).not.toContain('jacoco')
  expect(result.coverage).toBeUndefined()
  expect(result.coverageNotice).toBe('tool-missing')
  expect(result.coverageDetail).toContain('jacoco-maven-plugin')
  expect(result.tests).toHaveLength(1)
  expect(result.build.status).toBe('success')
})

it('does not attach an older coverage report when no tests matched', async () => {
  const root = await tempRoot()
  await mkdir(path.join(root, 'src', 'main', 'java', 'example'), { recursive: true })
  await writeFile(path.join(root, 'src', 'main', 'java', 'example', 'Old.java'), 'class Old {}\n')
  await mkdir(path.join(root, 'target', 'site', 'jacoco'), { recursive: true })
  await writeFile(
    path.join(root, 'target', 'site', 'jacoco', 'jacoco.xml'),
    '<report name="old"><package name="example"><sourcefile name="Old.java"><line nr="1" mi="0" ci="1" mb="0" cb="0"/></sourcefile></package></report>'
  )
  const tasks = {
    run: vi.fn(async () => build('success', 'No tests to run', 1))
  } as unknown as MavenTasks
  const result = await runJUnit(root, request(true), tasks, () => {})
  expect(result.tests).toEqual([])
  expect(result.coverage).toBeUndefined()
  expect(result.coverageNotice).toBe('no-tests')
})

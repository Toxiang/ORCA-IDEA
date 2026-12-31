import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { JavaLaunch, JavaRunSession } from '../../shared/java-navigation/java-run'
import type { MavenBuild } from '../../shared/java-navigation/java-workspace'
import type { MavenTasks } from './maven-tasks'
import { SpringBootSession } from './spring-boot-session'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

it('marks a failing JUnit case failed even when coverage keeps Maven at exit 0', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'orca-spring-junit-')))
  roots.push(root)
  await writeFile(path.join(root, 'pom.xml'), '<project/>')
  await mkdir(path.join(root, 'target', 'surefire-reports'), { recursive: true })
  const tasks = {
    run: vi.fn(async (): Promise<MavenBuild> => {
      await writeFile(
        path.join(root, 'target', 'surefire-reports', 'TEST-example.FailingTest.xml'),
        '<testsuite name="example.FailingTest" tests="1" failures="1"><testcase classname="example.FailingTest" name="fails"><failure message="expected 1">boom</failure></testcase></testsuite>'
      )
      return {
        id: 'run-1',
        status: 'success',
        command: 'mvn',
        output: 'BUILD SUCCESS',
        problems: [],
        startedAt: 1,
        endedAt: 2,
        exitCode: 0
      }
    }),
    cancel: vi.fn()
  } as unknown as MavenTasks
  const req: JavaLaunch = {
    worktreeId: 'wt-1',
    projectRoot: root,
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
      test: 'example.FailingTest',
      coverage: true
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
  const sessions: JavaRunSession[] = []
  const session = new SpringBootSession(
    root,
    req,
    tasks,
    'unused-helper',
    (next) => sessions.push(next),
    () => {}
  )
  await session.start()
  const last = sessions.at(-1)
  expect(last?.status).toBe('failed')
  expect(last?.results?.[0]?.state).toBe('failed')
  expect(last?.coverageNotice).toBe('tests-failed')
})

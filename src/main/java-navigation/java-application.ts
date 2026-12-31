import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { JavaLaunch } from '../../shared/java-navigation/java-run'
import { executableJar, prepareJar, isolateJar } from './executable-jar'
import type { MavenTasks } from './maven-tasks'

export async function buildJavaApplication(
  root: string,
  req: JavaLaunch,
  tasks: MavenTasks,
  output: (text: string) => void,
  stopped: () => boolean
) {
  const { launch } = req
  const name = (launch.kind === 'main' ? launch.mainClass : launch.bootMainClass)?.trim() ?? ''
  const main = launch.kind === 'main' || !!name
  if (main && !/^[\p{L}_$][\p{L}\p{N}_$]*(?:\.[\p{L}_$][\p{L}\p{N}_$]*)*$/u.test(name)) {
    throw new Error('请填写完整主类名')
  }
  const before = launch.beforeLaunch?.trim() ?? ''
  if (before && !/^(?:clean|validate|generate-sources|compile|test|verify|package)$/.test(before)) {
    throw new Error('不支持此启动前任务')
  }
  const { cwd, jdk, spawn } = await prepareJar(root, req)
  if (stopped()) {
    throw new Error('启动已取消')
  }
  async function build(goals: string, file?: string) {
    const result = await tasks.runForSession(
      root,
      { ...req, pom: launch.pom, alsoMake: true, goals },
      (progress) => output(progress.output),
      stopped,
      file
    )
    output(result.output)
    if (stopped() || result.status !== 'success') {
      throw new Error('构建未成功，已取消启动')
    }
    return result
  }
  if (before) {
    await build(before + (before === 'test' || before === 'verify' ? ' -DskipTests=false' : ''))
  }
  if (!main) {
    const result = await build('package -DskipTests -Dmaven.jar.forceCreation=true')
    return { jdk, spawn, ...(await isolateJar(await executableJar(root, cwd, result.startedAt))) }
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), 'orca-main-'))
  try {
    const file = path.join(dir, 'classpath.txt')
    await build(
      'compile org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath -DincludeScope=runtime -Dmdep.outputEncoding=UTF-8 -Dmdep.regenerateFile=true',
      file
    )
    const libraries = (await readFile(file, 'utf8')).trim()
    const cp = [path.resolve(cwd, 'target/classes'), libraries].filter(Boolean).join(path.delimiter)
    return {
      jdk,
      jar: name,
      clean: async () => {},
      spawn: (entry: string, port?: number) => spawn(entry, port, cp)
    }
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

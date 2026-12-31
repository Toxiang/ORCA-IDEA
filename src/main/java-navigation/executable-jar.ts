import os from 'node:os'
import { copyFile, mkdtemp, rm, readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { spawnProcess } from '@orca/process-host'
import type { JavaLaunch } from '../../shared/java-navigation/java-run'
import { checkedPom, projectJdk } from './maven-environment'
import { splitJavaArgs } from './java-debug-protocol'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'

export async function executableJar(root: string, cwd: string, started: number): Promise<string> {
  const target = await realpath(path.join(cwd, 'target'))
  if (!isStrictlyInsideCanonicalRoot(root, target)) {
    throw new Error('target 必须在工作区内')
  }
  const files = await readdir(target, { withFileTypes: true })
  const jars: string[] = []
  for (const file of files) {
    if (
      !file.isFile() ||
      !file.name.endsWith('.jar') ||
      /-(sources|tests|javadoc)\.jar$/.test(file.name) ||
      file.name.startsWith('original-')
    ) {
      continue
    }
    const jar = path.join(target, file.name)
    if ((await stat(jar)).mtimeMs >= started) {
      jars.push(jar)
    }
  }
  if (jars.length !== 1) {
    throw new Error(
      '需要模块 target 下唯一的本次构建可执行 JAR，请检查 spring-boot-maven-plugin 的 repackage 配置'
    )
  }
  return jars[0]
}
export async function isolateJar(source: string) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'orca-boot-'))
  const jar = path.join(dir, path.basename(source))
  const clean = () => rm(dir, { recursive: true, force: true, maxRetries: 4 }).catch(() => {})
  try {
    await copyFile(source, jar)
    return { jar, clean }
  } catch (e) {
    await clean()
    throw e
  }
}

export async function prepareJar(root: string, req: JavaLaunch) {
  const { launch, config } = req
  const vm = splitJavaArgs(launch.vmArgs)
  const args = splitJavaArgs(launch.args)
  if (vm.some((arg) => !arg.startsWith('-') || /^(-jar$|-agentlib:jdwp|-Xrunjdwp)/.test(arg))) {
    throw new Error('请提供独立的 JVM 选项，调试地址由 Orca 分配')
  }
  if (launch.kind !== 'main' && launch.profiles.trim()) {
    args.unshift(`--spring.profiles.active=${launch.profiles.trim()}`)
  }
  const cwd = path.dirname(await checkedPom(root, launch.pom))
  const working = launch.cwd?.trim() ? await realpath(path.resolve(root, launch.cwd.trim())) : cwd
  if (
    (working !== root && !isStrictlyInsideCanonicalRoot(root, working)) ||
    !(await stat(working)).isDirectory()
  ) {
    throw new Error('工作目录必须在工作区内')
  }
  const variables: Record<string, string> = Object.create(null)
  for (const line of (launch.env ?? '').split(/\r?\n/)) {
    if (!line.trim()) {
      continue
    }
    const pair = /^([a-zA-Z_][a-zA-Z_0-9]*)=([^\0]*)$/.exec(line)
    if (!pair) {
      throw new Error('每行环境变量请使用 KEY=value')
    }
    variables[pair[1]] = pair[2]
  }
  const jdk = await projectJdk(config.javaHome)
  if (!jdk) {
    throw new Error('请检查项目 JDK')
  }
  return {
    cwd,
    jdk,
    spawn(jar: string, port?: number, classpath?: string) {
      const debug = port
        ? [`-agentlib:jdwp=transport=dt_socket,server=n,suspend=y,address=127.0.0.1:${port}`]
        : []

      return spawnProcess({
        program: jdk.executable,
        args: [
          ...debug,
          '-Dsun.stdout.encoding=UTF-8',
          '-Dsun.stderr.encoding=UTF-8',
          '-Dlogging.charset.console=UTF-8',
          '-DCONSOLE_LOG_CHARSET=UTF-8',
          ...vm,
          ...(classpath ? ['-cp', classpath, jar] : ['-jar', jar]),
          ...args
        ],
        cwd: working,
        env: { ...process.env, ...variables, JAVA_HOME: jdk.home },
        stdio: 'pipe',
        detached: process.platform !== 'win32',
        timeoutMs: null
      })
    }
  }
}

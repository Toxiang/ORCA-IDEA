import { readdir, readFile, stat, realpath } from 'node:fs/promises'
import path from 'node:path'
import type { MavenInspection } from '../../shared/java-navigation/java-tools'
import type { JavaWorkspaceConfig } from '../../shared/java-navigation/java-workspace'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import { describeToolchain, discoverJdks, pathBins } from './project-toolchain'
export { projectJdk } from './project-toolchain'

const win = process.platform === 'win32'
const mvn = win ? 'mvn.cmd' : 'mvn'
const wrapper = win ? 'mvnw.cmd' : 'mvnw'
async function file(p: string): Promise<boolean> {
  return (await stat(p).catch(() => null))?.isFile() ?? false
}
export async function resolveMaven(
  root: string,
  dir: string,
  config: JavaWorkspaceConfig
): Promise<string> {
  if (config.mavenSource === 'custom') {
    const p = path.join(config.mavenHome, 'bin', mvn)
    return path.isAbsolute(config.mavenHome) && (await file(p)) ? p : ''
  }
  if (config.mavenSource !== 'system') {
    for (let d = dir; d === root || isStrictlyInsideCanonicalRoot(root, d); d = path.dirname(d)) {
      const p = path.join(d, wrapper)
      if ((await file(p)) && isStrictlyInsideCanonicalRoot(root, await realpath(p))) {
        return p
      }
      if (d === root || d === path.dirname(d)) {
        break
      }
    }
    if (config.mavenSource === 'wrapper') {
      return ''
    }
  }
  for (const bin of [
    ...pathBins(),
    ...[process.env.MAVEN_HOME, process.env.M2_HOME].flatMap((h) =>
      h && path.isAbsolute(h) ? [path.join(h, 'bin')] : []
    )
  ]) {
    const p = path.join(bin, mvn)
    if (await file(p)) {
      return p
    }
  }
  return ''
}

export async function checkedPom(root: string, relative: string): Promise<string> {
  const p = await realpath(path.resolve(root, relative))
  if (!isStrictlyInsideCanonicalRoot(root, p) || !p.endsWith('.xml') || !(await file(p))) {
    throw new Error('请选择工作区内的 Maven POM 文件')
  }
  return p
}

export async function inspectMaven(
  root: string,
  config: JavaWorkspaceConfig,
  previewOnly = false
): Promise<MavenInspection> {
  const warnings: string[] = []
  const poms: MavenInspection['poms'] = []
  const skip = new Set([
    'node_modules',
    'target',
    'build',
    'out',
    'dist',
    'vendor',
    '.git',
    '.idea',
    '.mvn'
  ])
  const chosen = config.pom ? await checkedPom(root, config.pom) : null
  const queue = [{ dir: chosen ? path.dirname(chosen) : root, depth: 0 }]
  let bytes = 0
  async function add(p: string): Promise<void> {
    const pom = path.relative(root, p).split(path.sep).join('/')
    if (poms.some((item) => item.pom === pom)) {
      return
    }
    const size = (await stat(p)).size
    if (size > 1024 * 1024) {
      warnings.push(`POM 超过 1 MB · ${pom}`)
      return
    }
    bytes += size
    poms.push({ pom, xml: await readFile(p, 'utf8') })
  }
  if (chosen && !previewOnly) {
    await add(chosen)
  }
  for (let i = 0; !previewOnly && i < queue.length; i++) {
    if (i >= 1200 || poms.length >= 256 || bytes > 8 * 1024 * 1024) {
      warnings.push('已达到扫描上限，请指定 POM')
      break
    }
    const { dir, depth } = queue[i]
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    const hasPom = entries.some((e) => e.isFile() && e.name === 'pom.xml')
    if (hasPom) {
      await add(await checkedPom(root, path.join(dir, 'pom.xml')))
    }
    if (depth >= 9) {
      continue
    }
    for (const entry of entries) {
      if (
        entry.isDirectory() &&
        !skip.has(entry.name) &&
        !entry.name.startsWith('.') &&
        !(hasPom && entry.name === 'src')
      ) {
        queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 })
      }
    }
  }
  const jdks = await discoverJdks(config.javaHome, previewOnly)
  const jdk = config.javaHome ? jdks.find((item) => item.home === config.javaHome) : jdks[0]
  const dir = path.dirname(chosen ?? path.resolve(root, poms[0]?.pom ?? 'pom.xml'))
  const mavenPath = await resolveMaven(root, dir, config)
  if (!jdk) {
    warnings.push('未找到完整 JDK，请配置包含 bin/javac 的 JDK 目录')
  }
  if (!mavenPath) {
    warnings.push('未找到 Maven，请指定 Maven Home 或检查 Wrapper')
  }
  const toolchain = await describeToolchain(
    root,
    config,
    config.pom || poms[0]?.pom || '',
    mavenPath,
    jdks
  )
  if (config.settingsFile && !toolchain.settingsExists) {
    warnings.push('找不到 settings.xml')
  }
  return {
    poms,
    toolchain,
    warnings,
    mavenPath,
    javaHome: jdk?.home ?? '',
    javaVersion: jdk?.version ?? ''
  }
}

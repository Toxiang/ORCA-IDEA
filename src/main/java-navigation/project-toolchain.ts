import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type {
  JavaToolchain,
  JavaWorkspaceConfig
} from '../../shared/java-navigation/java-workspace'
import { comparableLocalPath, isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import { javaMajorVersion, type JdkInstallation } from './jdtls-environment'

const win = process.platform === 'win32'
const bin = (name: string) => (win ? `${name}.exe` : name)

async function smallFile(file: string): Promise<string> {
  const info = await stat(file).catch(() => null)
  return info?.isFile() && info.size < 1024 * 1024 ? readFile(file, 'utf8').catch(() => '') : ''
}

export function pathBins(): string[] {
  return (process.env.PATH ?? '')
    .split(path.delimiter)
    .map((p) => p.replace(/^"|"$/g, ''))
    .filter((p) => path.isAbsolute(p))
}

async function readJdk(home: string): Promise<JdkInstallation | null> {
  if (!path.isAbsolute(home)) {
    return null
  }
  const executable = path.join(home, 'bin', bin('java'))
  const compiler = path.join(home, 'bin', bin('javac'))
  const exists = await Promise.all(
    [compiler, executable].map((p) =>
      stat(p).then(
        (s) => s.isFile(),
        () => false
      )
    )
  )
  if (!exists.every(Boolean)) {
    return null
  }
  const release = await smallFile(path.join(home, 'release'))
  const version = /^JAVA_VERSION="([^"]+)"/m.exec(release)?.[1] ?? ''
  const major = javaMajorVersion(version)
  return major ? { home, executable, version, major } : null
}

async function standardHomes(): Promise<string[]> {
  const dirs = [
    path.join(homedir(), '.jdks'),
    path.join(homedir(), '.sdkman', 'candidates', 'java'),
    ...(win
      ? ['Java', 'Eclipse Adoptium', 'Microsoft'].map((vendor) =>
          path.join(process.env.ProgramFiles || 'C:\\Program Files', vendor)
        )
      : process.platform === 'darwin'
        ? [
            '/Library/Java/JavaVirtualMachines',
            path.join(homedir(), 'Library/Java/JavaVirtualMachines')
          ]
        : ['/usr/lib/jvm'])
  ]
  const parent =
    process.env.JAVA_HOME && path.isAbsolute(process.env.JAVA_HOME)
      ? path.dirname(process.env.JAVA_HOME)
      : ''
  if (parent && parent !== path.parse(parent).root) {
    dirs.push(parent)
  }
  const candidates = await Promise.all(
    dirs.map(async (dir) => {
      const names = await readdir(dir).catch(() => [])
      return names
        .filter((name) => dir !== parent || /java|jdk|temurin|corretto|zulu/i.test(name))
        .slice(0, 40)
        .map((name) => path.join(dir, name, name.endsWith('.jdk') ? 'Contents/Home' : ''))
    })
  )
  return candidates.flat()
}

export async function discoverJdks(home: string, all: boolean): Promise<JdkInstallation[]> {
  if (home && !all) {
    const explicit = await readJdk(home)
    return explicit ? [explicit] : []
  }
  const seen = new Set<string>()
  const result: JdkInstallation[] = []
  async function add(candidates: (string | undefined)[]) {
    const unique = candidates.filter((candidate): candidate is string => {
      if (!candidate || !path.isAbsolute(candidate)) {
        return false
      }
      const key = comparableLocalPath(candidate)
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
    const found = await Promise.all(unique.map(readJdk))
    for (const item of found) {
      if (item) {
        result.push(item)
      }
    }
  }
  await add([
    home,
    process.env.JAVA_HOME,
    ...pathBins().map((b) => path.dirname(b)),
    process.env.ORCA_JAVA17_HOME,
    process.env.ORCA_JAVA_HOME_21
  ])
  if (all || !result.length) {
    const linked = await Promise.all(
      pathBins().map((dir) =>
        realpath(path.join(dir, bin('javac'))).then(
          (p) => path.dirname(path.dirname(p)),
          () => undefined
        )
      )
    )
    await add([...linked, ...(await standardHomes())])
  }
  return result
}

export async function projectJdk(home: string): Promise<JdkInstallation | null> {
  return (await discoverJdks(home, false))[0] ?? null
}

async function readRepository(file: string): Promise<string> {
  if (!file.toLowerCase().endsWith('.xml')) {
    return ''
  }
  const xml = (await smallFile(file)).replace(/<!--[\s\S]*?-->/g, '')
  if (/<!DOCTYPE/i.test(xml) || !/<settings(?:\s|>)/.test(xml)) {
    return ''
  }
  const value = /<localRepository\s*>([^<]+)<\/localRepository>/.exec(xml)?.[1]?.trim()
  if (!value) {
    return ''
  }
  return value.replaceAll('&amp;', '&').replaceAll('${user.home}', () => homedir())
}

export async function describeToolchain(
  root: string,
  config: JavaWorkspaceConfig,
  pom: string,
  mavenPath: string,
  jdks: JdkInstallation[]
): Promise<JavaToolchain> {
  const wrapper = /^mvnw(?:\.cmd)?$/i.test(path.basename(mavenPath))
  const program = mavenPath ? await realpath(mavenPath).catch(() => mavenPath) : ''
  const mavenHome = program && !wrapper ? path.dirname(path.dirname(program)) : ''
  let mavenVersion = ''
  if (wrapper) {
    const properties = await realpath(
      path.join(path.dirname(mavenPath), '.mvn', 'wrapper', 'maven-wrapper.properties')
    ).catch(() => '')
    if (properties && isStrictlyInsideCanonicalRoot(root, properties)) {
      const text = await smallFile(properties)
      mavenVersion =
        /^\s*distributionUrl\s*=.*\/apache-maven-([\w.-]+?)-bin\.(?:zip|tar\.gz)/m.exec(
          text
        )?.[1] ?? ''
    }
  } else if (mavenHome) {
    const jars = await readdir(path.join(mavenHome, 'lib')).catch(() => [])
    mavenVersion =
      jars.map((name) => /^maven-core-(\d[\w.-]*)\.jar$/.exec(name)?.[1]).find(Boolean) ?? ''
  }
  const settingsFile = config.settingsFile || path.join(homedir(), '.m2', 'settings.xml')
  const settingsExists =
    path.isAbsolute(settingsFile) &&
    (await stat(settingsFile).then(
      (s) => s.isFile(),
      () => false
    ))
  const localRepository =
    config.localRepository ||
    (settingsExists && (await readRepository(settingsFile))) ||
    (mavenHome && (await readRepository(path.join(mavenHome, 'conf', 'settings.xml')))) ||
    path.join(homedir(), '.m2', 'repository')
  const invalidRepository =
    !!config.localRepository &&
    (!path.isAbsolute(localRepository) ||
      (await stat(localRepository).then(
        (s) => !s.isDirectory(),
        () => false
      )))
  return {
    jdks: jdks.map(({ home, version }) => ({ home, version })),
    mavenVersion,
    mavenHome,
    wrapper,
    settingsFile,
    settingsExists,
    localRepository,
    invalidRepository,
    pom
  }
}

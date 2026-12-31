import { lstat, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { JavaWorkspaceConfig } from '../../shared/java-navigation/java-workspace'

export type IdeaMavenConfig = {
  mavenHome: string
  settingsFile: string
  localRepository: string
}

const EMPTY_IDEA_MAVEN_CONFIG: IdeaMavenConfig = {
  mavenHome: '',
  settingsFile: '',
  localRepository: ''
}
const IDEA_WORKSPACE_XML_MAX_CHARS = 1_000_000
const TARGET_OPTIONS = new Set(['customMavenHome', 'userSettingsFile', 'localRepository'])
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }
  return false
}

/** Local absolute paths only: no UNC/network paths, URL schemes, device paths, or unresolved macros. */
export function isSafeLocalIdeaPath(value: string): boolean {
  if (!value || value.length > 4096 || hasControlChars(value)) {
    return false
  }
  if (/^(?:\\\\|\/\/)/.test(value) || value.startsWith('\\\\?\\') || value.startsWith('\\\\.\\')) {
    return false
  }
  if (/\$[A-Za-z_][\w.-]*\$|\$\{[^}]+\}|%[A-Za-z_][\w]*%/.test(value)) {
    return false
  }
  if (value === '~' || value.startsWith('~/') || value.startsWith('~\\')) {
    return false
  }
  if (value.split(/[\\/]+/).some((segment) => segment === '..')) {
    return false
  }
  if (process.platform === 'win32') {
    return /^[A-Za-z]:[\\/]/.test(value) && !value.slice(2).includes(':')
  }
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)) {
    return false
  }
  return /^\/(?!\/)/.test(value)
}

function decodeXmlAttribute(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|amp|lt|gt|quot|apos);/g,
    (match, entity: string) => {
      if (entity.startsWith('#')) {
        const code =
          entity[1]?.toLowerCase() === 'x'
            ? Number.parseInt(entity.slice(2), 16)
            : Number.parseInt(entity.slice(1), 10)
        return Number.isInteger(code) &&
          code > 0 &&
          code <= 0x10ffff &&
          !(code >= 0xd800 && code <= 0xdfff)
          ? String.fromCodePoint(code)
          : match
      }
      return NAMED_ENTITIES[entity] ?? match
    }
  )
}

function parseOptionAttributes(raw: string): Map<string, string> {
  const attributes = new Map<string, string>()
  const pattern = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  for (const match of raw.matchAll(pattern)) {
    const name = match[1]
    if (name && !attributes.has(name)) {
      attributes.set(name, match[2] ?? match[3] ?? '')
    }
  }
  return attributes
}

function expandIdeaPathMacros(value: string, projectRoot: string): string {
  return value
    .replaceAll('$PROJECT_DIR$', projectRoot)
    .replaceAll('${PROJECT_DIR}', projectRoot)
    .trim()
}

/** Extracts only the three Maven path options from workspace.xml; no XML features, no external entities. */
export function parseIdeaMavenWorkspaceXml(xml: string, projectRoot: string): IdeaMavenConfig {
  if (
    typeof xml !== 'string' ||
    !xml ||
    xml.length > IDEA_WORKSPACE_XML_MAX_CHARS ||
    !isSafeLocalIdeaPath(projectRoot) ||
    /<!(?:DOCTYPE|ENTITY)\b/i.test(xml)
  ) {
    return EMPTY_IDEA_MAVEN_CONFIG
  }
  const withoutComments = xml.replace(/<!--[\s\S]*?-->/g, '')
  const section = /<MavenGeneralSettings\b[^>]*>([\s\S]*?)<\/MavenGeneralSettings\s*>/i.exec(
    withoutComments
  )?.[1]
  if (!section) {
    return EMPTY_IDEA_MAVEN_CONFIG
  }
  const values = new Map<string, string>()
  for (const match of section.matchAll(/<option\b([^>]*)>/gi)) {
    const attributes = parseOptionAttributes(match[1] ?? '')
    const name = attributes.get('name')
    if (!name || !TARGET_OPTIONS.has(name) || values.has(name)) {
      continue
    }
    const rawValue = attributes.get('value')
    if (rawValue === undefined) {
      continue
    }
    const value = expandIdeaPathMacros(decodeXmlAttribute(rawValue), projectRoot)
    if (isSafeLocalIdeaPath(value)) {
      values.set(name, value)
    }
  }
  return {
    mavenHome: values.get('customMavenHome') ?? '',
    settingsFile: values.get('userSettingsFile') ?? '',
    localRepository: values.get('localRepository') ?? ''
  }
}

async function exists(location: string, directory: boolean) {
  if (!location || !path.isAbsolute(location)) {
    return false
  }
  const info = await stat(location).catch(() => null)
  return directory ? !!info?.isDirectory() : !!info?.isFile()
}

async function readIdeaMavenConfig(root: string): Promise<IdeaMavenConfig> {
  if (!isSafeLocalIdeaPath(root)) {
    return EMPTY_IDEA_MAVEN_CONFIG
  }
  const dir = path.join(root, '.idea')
  const file = path.join(dir, 'workspace.xml')
  try {
    if (!(await lstat(dir)).isDirectory()) {
      return EMPTY_IDEA_MAVEN_CONFIG
    }
    const info = await lstat(file)
    if (!info.isFile() || info.size > IDEA_WORKSPACE_XML_MAX_CHARS) {
      return EMPTY_IDEA_MAVEN_CONFIG
    }
    const found = parseIdeaMavenWorkspaceXml(await readFile(file, 'utf8'), root)
    const mvn = process.platform === 'win32' ? 'mvn.cmd' : 'mvn'
    const [maven, settings, repository] = await Promise.all([
      found.mavenHome && exists(path.join(found.mavenHome, 'bin', mvn), false),
      /\.xml$/i.test(found.settingsFile) && exists(found.settingsFile, false),
      exists(found.localRepository, true)
    ])
    return {
      mavenHome: maven ? found.mavenHome : '',
      settingsFile: settings ? found.settingsFile : '',
      localRepository: repository ? found.localRepository : ''
    }
  } catch {
    return EMPTY_IDEA_MAVEN_CONFIG
  }
}

/** Explicit user config wins. IDEA values only fill auto/empty fields. */
export function mergeIdeaMavenConfig(
  config: JavaWorkspaceConfig,
  discovered: IdeaMavenConfig
): JavaWorkspaceConfig {
  if (!discovered.mavenHome && !discovered.settingsFile && !discovered.localRepository) {
    return config
  }
  const manualSettings = config.settingsFile.trim().length > 0
  const manualLocalRepository = config.localRepository.trim().length > 0
  const useIdeaMaven =
    config.mavenSource === 'auto' && !config.mavenHome && Boolean(discovered.mavenHome)
  const settingsFile = manualSettings
    ? config.settingsFile
    : discovered.settingsFile || config.settingsFile
  const localRepository =
    manualLocalRepository || manualSettings
      ? config.localRepository
      : discovered.localRepository || config.localRepository
  return {
    ...config,
    mavenSource: useIdeaMaven ? 'custom' : config.mavenSource,
    mavenHome: useIdeaMaven ? discovered.mavenHome : config.mavenHome,
    settingsFile,
    localRepository
  }
}

/** Effective config for inspect/build: does not persist or mutate the user's saved defaults. */
export async function withIdeaMavenConfig(
  projectRoot: string,
  config: JavaWorkspaceConfig
): Promise<JavaWorkspaceConfig> {
  const discovered = await readIdeaMavenConfig(projectRoot)
  return mergeIdeaMavenConfig(config, discovered)
}

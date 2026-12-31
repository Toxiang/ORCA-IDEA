import { randomUUID } from 'node:crypto'
import { readFile, stat, writeFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import type { MavenInspection } from '../../shared/java-navigation/java-tools'
import type { JavaWorkspaceConfig } from '../../shared/java-navigation/java-workspace'

export type JavaIndexSettings = {
  javaHome: string
  settingsFile: string
  globalSettings?: string
  localRepository: string
  offline: boolean
  cleanup?: () => Promise<void>
}

export async function indexSettings(
  model: MavenInspection,
  config: JavaWorkspaceConfig
): Promise<JavaIndexSettings> {
  const tools = model.toolchain
  const globalFile = tools?.mavenHome ? path.join(tools.mavenHome, 'conf', 'settings.xml') : ''
  return {
    javaHome: model.javaHome,
    settingsFile: tools?.settingsExists ? tools.settingsFile : config.settingsFile,
    globalSettings:
      globalFile && (await stat(globalFile).catch(() => null))?.isFile() ? globalFile : '',
    localRepository: config.localRepository,
    offline: config.offline !== false
  }
}

// m2e reads the local repository from Maven settings, independently of the CLI.
export async function mavenImportSettings(dataDir: string, config?: JavaIndexSettings) {
  if (!config?.localRepository) {
    return config
  }
  const repository = config.localRepository
  if (!path.isAbsolute(repository) || repository.includes('${')) {
    throw new Error('请为 Java 索引选择绝对路径的 Maven 本地仓库')
  }
  if (config.settingsFile) {
    const info = await stat(config.settingsFile)
    if (!info.isFile() || info.size > 4 * 1024 * 1024) {
      throw new Error('请检查 Maven settings.xml 文件')
    }
  }
  const xml = config.settingsFile ? await readFile(config.settingsFile, 'utf8') : '<settings/>'
  const escaped = repository
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  const element = `<localRepository>${escaped}</localRepository>`
  let updated = false
  const body = xml.replace(
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<localRepository\s*(?:\/>|>[\s\S]*?<\/localRepository\s*>)/g,
    (match) => {
      if (match.startsWith('<!')) {
        return match
      }
      updated = true
      return element
    }
  )
  const merged = updated
    ? body
    : body.replace(/<!--[\s\S]*?-->|<settings(?:\s[^>]*?)?\/?>/g, (match) => {
        if (match.startsWith('<!') || updated) {
          return match
        }
        updated = true
        return match.endsWith('/>')
          ? `${match.slice(0, -2)}>${element}</settings>`
          : `${match}${element}`
      })
  if (!updated || /<!DOCTYPE/i.test(xml)) {
    throw new Error('无法读取 Maven settings.xml，请检查项目设置')
  }
  const settingsFile = path.join(dataDir, `orca-m2e-${randomUUID()}.xml`)
  await writeFile(settingsFile, merged, { mode: 0o600, flag: 'wx' })
  return { ...config, settingsFile, cleanup: () => unlink(settingsFile).catch(() => {}) }
}

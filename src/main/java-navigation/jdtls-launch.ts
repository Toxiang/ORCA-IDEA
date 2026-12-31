import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import lombok from './lombok-runtime.json'
import type { JdtlsProcessOptions } from './jdtls-lsp-client'
import { javaNavigationResourcesRoot } from './jdtls-environment'
import type { JavaNavigationSessionOptions } from './java-navigation-session'

// A Java agent runs inside the language service. Never load one from the project's classpath.
export async function resolveLombokAgent(options: JavaNavigationSessionOptions) {
  const paths = [path.join(javaNavigationResourcesRoot(options), 'java-navigation')]
  if (!options.isPackaged) {
    paths.push(path.resolve(options.appPath, '..', '.agent-specs', 'portable-jdtls-build', 'cache'))
  }
  for (const dir of paths) {
    const file = path.join(dir, lombok.archiveName)
    const info = await stat(file).catch(() => null)
    if (info?.isFile() && info.size === lombok.size) {
      const bytes = await readFile(file).catch(() => null)
      if (bytes && createHash('sha256').update(bytes).digest('hex') === lombok.sha256) {
        return file
      }
    }
  }
  return undefined
}

export function jdtlsArgs(options: JdtlsProcessOptions): string[] {
  return [
    '-Declipse.application=org.eclipse.jdt.ls.core.id1',
    '-Dosgi.bundles.defaultStartLevel=4',
    '-Declipse.product=org.eclipse.jdt.ls.core.product',
    '-Dlog.level=WARNING',
    '-Djava.import.generatesMetadataFilesAtProjectRoot=false',
    '-Xmx1G',
    '--add-modules=ALL-SYSTEM',
    '--add-opens',
    'java.base/java.util=ALL-UNNAMED',
    '--add-opens',
    'java.base/java.lang=ALL-UNNAMED',
    ...(options.lombokJar ? [`-javaagent:${options.lombokJar}`] : []),
    '-jar',
    options.launcherJar,
    '-configuration',
    options.configDir,
    '-data',
    options.dataDir
  ]
}

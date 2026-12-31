import path from 'node:path'
import { readdir, realpath, stat, readFile } from 'node:fs/promises'
import type {
  SpringRequest,
  SpringResult,
  SpringRoute
} from '../../shared/java-navigation/java-tools'
import { checkedPom } from './maven-environment'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import { configSites } from './spring-config'
import { javaSites, type SymbolSite } from './spring-symbols'
import { springTargets } from './spring-lookup'

type Scan = Extract<SpringRequest, { action: 'navigate' | 'scan' }>
const cache = new Map<string, { stamp: string; sites: SymbolSite[] }>()
async function collect(root: string, req: Scan) {
  const sites: SymbolSite[] = []
  const seen = new Set<string>()
  const queue: { dir: string; module: string; resources: boolean }[] = []
  let partial = req.poms.length > 128
  for (const pom of new Set(req.poms.slice(0, 128))) {
    const base = path.dirname(await checkedPom(root, pom))
    const module = path.relative(root, base).split(path.sep).join('/')
    for (const name of ['java', 'resources']) {
      const dir = await realpath(path.join(base, 'src/main', name)).catch(() => null)
      if (dir && isStrictlyInsideCanonicalRoot(root, dir)) {
        queue.push({ dir, module, resources: name === 'resources' })
      }
    }
  }
  let bytes = 0,
    files = 0
  for (const { dir, module, resources } of queue) {
    if (seen.has(dir)) {
      continue
    }
    seen.add(dir)
    if (seen.size > 3000) {
      return { sites, partial: true }
    }
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const filePath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!resources || entry.name === 'config') {
          queue.push({ dir: filePath, module, resources })
        }
        continue
      }
      if (
        !entry.isFile() ||
        !(resources
          ? /^application(?:-[\w.-]+)?\.(properties|ya?ml)$/.test(entry.name)
          : entry.name.endsWith('.java'))
      ) {
        continue
      }
      const info = await stat(filePath).catch(() => null)
      if (!info || info.size > 1024 * 1024) {
        partial = true
        continue
      }
      bytes += info.size
      if (++files > 6000 || bytes > 48 * 1024 * 1024 || sites.length > 60000) {
        return { sites, partial: true }
      }
      const relativePath = path.relative(root, filePath).split(path.sep).join('/')
      const draft =
        req.action === 'navigate' && req.relativePath.replaceAll('\\', '/') === relativePath
          ? req.text
          : undefined
      const key = `${root}\0${relativePath}`
      const stamp = `${info.mtimeMs}:${info.ctimeMs}:${info.size}`
      const previous = cache.get(key)
      if (draft === undefined && previous?.stamp === stamp) {
        sites.push(...previous.sites)
        continue
      }
      const canonical = await realpath(filePath).catch(() => null)
      if (!canonical || !isStrictlyInsideCanonicalRoot(root, canonical)) {
        continue
      }
      const source = draft ?? (await readFile(canonical, 'utf8').catch(() => null))
      if (source === null) {
        partial = true
        continue
      }
      const doc = { filePath, relativePath, module }
      const parsed = resources ? configSites(doc, source) : javaSites(doc, source)
      sites.push(...parsed)
      if (draft === undefined) {
        if (cache.size >= 6000) {
          cache.delete(cache.keys().next().value!)
        }
        cache.set(key, { stamp, sites: parsed })
      }
    }
  }
  return { sites, partial }
}

export async function scanSpring(root: string, req: Scan): Promise<SpringResult> {
  if (
    !Array.isArray(req.poms) ||
    (req.action === 'navigate' &&
      (typeof req.text !== 'string' ||
        req.text.length > 1024 * 1024 ||
        typeof req.relativePath !== 'string' ||
        typeof req.profiles !== 'string' ||
        !Number.isSafeInteger(req.line) ||
        !Number.isSafeInteger(req.column)))
  ) {
    throw new Error('Invalid Spring query')
  }
  const { sites, partial } = await collect(root, req)
  const services = new Map<string, string>()
  for (const site of sites) {
    if (site.kind === 'property' && site.service && /\/application\./.test(site.relativePath)) {
      services.set(site.module, site.service)
    }
  }
  const routes: SpringRoute[] = []
  for (const [index, site] of sites.entries()) {
    if (site.kind !== 'route') {
      continue
    }
    const service = services.get(site.module)
    sites[index] = { ...site, service }
    routes.push({
      method: site.method!,
      path: site.path!,
      relativePath: site.relativePath,
      line: site.first,
      service
    })
  }
  const output = partial || routes.length > 2000 ? '仅显示扫描上限内的结果' : undefined
  if (req.action === 'navigate') {
    return { targets: springTargets(sites, req, partial), output }
  }
  const mainClasses = sites
    .filter((site) => site.kind === 'main')
    .map((site) => ({
      module: site.module,
      mainClass: site.label,
      relativePath: site.relativePath,
      springBoot: !!site.springBoot
    }))
  return { routes: routes.slice(0, 2000), mainClasses, output }
}

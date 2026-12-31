import type { SpringLookup, SpringTarget } from '../../shared/java-navigation/java-tools'
import type { SymbolSite } from './spring-symbols'

function matchBeans(site: SymbolSite, beans: SymbolSite[]) {
  const matches = beans.filter(
    (bean) =>
      bean.types.includes(site.types[0]) &&
      (!site.names.length || bean.names.includes(site.names[0]))
  )
  const main = matches.filter((b) => b.primary)
  if (!matches.some((b) => b.uncertain) && main.length === 1) {
    return main
  }
  return matches
}
function serviceMatches(site: SymbolSite, all: SymbolSite[]) {
  const normalize = (s?: string) => s?.replace(/\{[^}]*\}/g, '{}')
  const same = all.filter(
    (t) =>
      t.kind === (site.kind === 'route' ? 'client' : 'route') &&
      t.method === site.method &&
      normalize(site.path) === normalize(t.path)
  )
  const exact = same.filter((t) => t.service && t.service === site.service)
  return exact.length
    ? exact
    : same.filter((t) => !t.service || !site.service).map((t) => ({ ...t, uncertain: true }))
}

export function springTargets(all: SymbolSite[], req: SpringLookup, partial: boolean) {
  const file = req.relativePath.replaceAll('\\', '/')
  const sites = all.filter(
    (t) => t.relativePath === file && t.first <= req.line && t.last >= req.line
  )
  const beans = all.filter((t) => t.kind === 'bean')
  const byType = new Map<string, SymbolSite[]>()
  for (const bean of beans) {
    for (const type of new Set(bean.types)) {
      const bucket = byType.get(type) ?? []
      bucket.push(bean)
      byType.set(type, bucket)
    }
  }
  const candidates = (s: SymbolSite) => matchBeans(s, byType.get(s.types[0]) ?? [])
  const profiles = req.profiles
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .toReversed()
  const targets = new Map<string, SpringTarget>()
  function rank(t: SymbolSite, origin: SymbolSite) {
    const profile = /application-([^/]+)\.(?:properties|ya?ml)$/.exec(t.relativePath)?.[1]
    const order = profile ? profiles.indexOf(profile) : profiles.length
    return (
      (origin.module === t.module ? 0 : profiles.length + 2) +
      (order < 0 ? profiles.length + 1 : order)
    )
  }
  const preferred = sites.filter(
    (t) =>
      t.line === req.line &&
      req.column >= t.column &&
      req.column <= t.column + t.label.split('.').at(-1)!.length
  )
  for (const site of preferred.length ? preferred : sites) {
    let found: SymbolSite[] = []
    if (site.kind === 'key') {
      found = all
        .filter((t) => t.kind === 'property' && t.names[0] === site.names[0])
        .sort((a, b) => rank(a, site) - rank(b, site))
    }
    if (site.kind === 'inject') {
      found = candidates(site)
    }
    if (site.kind === 'bean') {
      found = all.filter((t) => t.kind === 'inject' && candidates(t).includes(site))
    }
    if (site.kind === 'route' || site.kind === 'client') {
      found = serviceMatches(site, all)
    }
    for (const t of found) {
      const uncertain = partial || t.uncertain || site.uncertain || found.length > 1
      const name =
        t.kind === 'property' ? t.label : [t.service, t.label].filter(Boolean).join(' · ')
      const label = [
        t.module || '.',
        name,
        site.kind === 'inject' && site.names[0] ? `@Qualifier ${site.names[0]}` : ''
      ]
        .filter(Boolean)
        .join('  ·  ')
      const { filePath, relativePath, line, column } = t
      targets.set(`${filePath}:${line}:${column}`, {
        filePath,
        relativePath,
        line,
        column,
        label,
        uncertain
      })
    }
  }
  return [...targets.values()].slice(0, 200)
}

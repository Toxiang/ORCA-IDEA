// Adapted from OpenIDEA src/features/build-tools/model.ts (03407d3e0188576df77c5b1713239637aec97a4a), with local POM paths and DOM parsing.
import type { MavenInspection } from '../../../../shared/java-navigation/java-tools'
import type { MavenModule, MavenModel } from '../../../../shared/java-navigation/java-workspace'

function children(node: Element | undefined, name: string): Element[] {
  return node ? [...node.children].filter((item) => item.localName === name) : []
}
function value(node: Element, name: string): string {
  return children(node, name)[0]?.textContent?.trim() ?? ''
}

function target(pom: string, child: string): string {
  const parts = pom.split('/').slice(0, -1)
  for (const segment of child.replaceAll('\\', '/').split('/')) {
    if (!segment || segment === '.') {
      continue
    }
    if (segment === '..') {
      if (!parts.length) {
        return ''
      }
      parts.pop()
    } else {
      parts.push(segment)
    }
  }
  if (!parts.at(-1)?.endsWith('.xml')) {
    parts.push('pom.xml')
  }
  return parts.join('/')
}
export function mavenModel({ poms, ...env }: MavenInspection, selected: string[]): MavenModel {
  const profiles = new Set<string>()
  const projects = new Map<string, { node: MavenModule; children: string[] }>()
  const nested = new Set<string>()
  for (const { pom, xml } of poms) {
    if (/<!DOCTYPE/i.test(xml)) {
      env.warnings.push(`DOCTYPE · ${pom}`)
      continue
    }
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const project = doc.documentElement
    if (project.localName !== 'project') {
      env.warnings.push(`POM XML · ${pom}`)
      continue
    }
    const scopes: Element[] = [project]
    const declared = children(children(project, 'profiles')[0], 'profile')
    for (const profile of declared) {
      const id = value(profile, 'id')
      if (!id) {
        continue
      }
      profiles.add(id)
      const activation = children(profile, 'activation')[0]
      if (
        selected.includes(id) ||
        (!selected.length && activation && value(activation, 'activeByDefault') === 'true')
      ) {
        scopes.push(profile)
      }
    }
    const node: MavenModule = {
      pom,
      name: value(project, 'artifactId') || pom,
      packaging: value(project, 'packaging') || 'jar',
      modules: [],
      plugins: [],
      dependencies: [],
      repositories: []
    }
    const links: string[] = []
    for (const scope of scopes) {
      const build = children(scope, 'build')[0]
      for (const plugin of children(children(build, 'plugins')[0], 'plugin')) {
        const id = value(plugin, 'artifactId')
        if (id) {
          node.plugins.push(id)
        }
      }
      for (const dep of children(children(scope, 'dependencies')[0], 'dependency')) {
        node.dependencies.push(
          ['groupId', 'artifactId', 'version']
            .map((k) => value(dep, k))
            .filter(Boolean)
            .join(':')
        )
      }
      for (const repo of [
        ...children(children(scope, 'repositories')[0], 'repository'),
        ...children(children(scope, 'pluginRepositories')[0], 'pluginRepository')
      ]) {
        const id = value(repo, 'id')
        const url = value(repo, 'url')
        if (id || url) {
          node.repositories.push(id && url ? `${id}:${url}` : id || url)
        }
      }
      for (const item of [
        ...children(children(scope, 'modules')[0], 'module'),
        ...children(children(scope, 'subprojects')[0], 'subproject')
      ]) {
        const link = target(pom, item.textContent?.trim() ?? '')
        if (link && link !== pom) {
          links.push(link)
          nested.add(link)
        }
      }
    }
    projects.set(pom, { node, children: links })
  }
  const seen = new Set<string>()
  function visit(pom: string): MavenModule[] {
    const entry = projects.get(pom)
    if (!entry) {
      env.warnings.push(`未找到模块 · ${pom}`)
      return []
    }
    if (seen.has(pom)) {
      return []
    }
    seen.add(pom)
    entry.node.modules = entry.children.flatMap(visit)
    return [entry.node]
  }
  const keys = [...projects.keys()]
  const roots = keys.filter((key) => !nested.has(key)).flatMap(visit)
  roots.push(...keys.flatMap(visit))
  return { ...env, roots, profiles: [...profiles].sort() }
}

export function reactorFor(roots: MavenModule[], pom: string): string {
  const includes = (node: MavenModule): boolean => node.pom === pom || node.modules.some(includes)
  return roots.find(includes)?.pom ?? pom
}

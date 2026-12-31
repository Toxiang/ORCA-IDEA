import type {
  JavaRunProfile,
  JavaRunView,
  JavaExceptionRule,
  JavaRunConfig
} from '../../../../shared/java-navigation/java-run'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { MavenModule } from '../../../../shared/java-navigation/java-workspace'
import type { JavaBreakpoint } from '../../../../shared/java-navigation/java-run'
import { toast } from 'sonner'
type Settings = Pick<JavaRunView, 'activeKey' | 'profiles' | 'watches' | 'rule'>
const blank: JavaRunConfig = {
  pom: '',
  profiles: '',
  args: '',
  vmArgs: '',
  kind: 'boot',
  reloadMode: 'manual'
}
const fallback: JavaExceptionRule = { mode: 'off', name: '' }
export function isDefaultRunProfile(profile?: JavaRunProfile): boolean {
  if (!profile || profile.key !== 'boot' || profile.name !== 'Spring Boot') {
    return false
  }
  const c = profile.config
  return (
    (!c.kind || c.kind === 'boot') &&
    !c.pom &&
    !c.mainClass &&
    !c.bootMainClass &&
    !c.profiles &&
    !c.args &&
    !c.vmArgs &&
    !c.javaHome &&
    !c.cwd &&
    !c.env &&
    !c.beforeLaunch &&
    !c.rememberArgs &&
    (!c.reloadMode || c.reloadMode === 'manual')
  )
}
export function readProfiles(key: string): Settings {
  const first: JavaRunProfile = { key: 'boot', name: 'Spring Boot', config: { ...blank } }
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}')
    const profiles: JavaRunProfile[] = (Array.isArray(stored?.profiles) ? stored.profiles : [])
      .filter(
        (p: JavaRunProfile) =>
          p?.config &&
          typeof p.name === 'string' &&
          typeof p.key === 'string' &&
          /^[a-z0-9-]+$/.test(p.key)
      )
      .slice(0, 32)
    if (profiles.length) {
      return {
        profiles,
        activeKey: profiles.find((p) => p.key === stored.activeKey)?.key ?? profiles[0].key,
        watches: Array.isArray(stored.watches)
          ? stored.watches.filter((w: unknown) => typeof w === 'string').slice(0, 24)
          : [],
        rule: typeof stored.rule?.name === 'string' ? stored.rule : fallback
      }
    }
  } catch {}
  return { profiles: [first], activeKey: first.key, watches: [], rule: fallback }
}
export function saveProfiles(key: string, view: Settings) {
  const { profiles, watches, rule, activeKey } = view
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        profiles: profiles
          .filter((p) => !p.temporary)
          .map((p) =>
            p.config.rememberArgs
              ? p
              : { ...p, config: { ...p.config, args: '', vmArgs: '', env: '' } }
          ),
        watches,
        rule,
        activeKey: profiles.find((p) => p.key === activeKey && !p.temporary)?.key
      })
    )
  } catch (error) {
    toast.error(String(error))
  }
}

export function profileActions(
  read: () => JavaRunView,
  update: (patch: Partial<JavaRunView>) => void
) {
  function select(key: string) {
    const v = read()
    const profile = v.profiles.find((p) => p.key === key)
    if (profile) {
      update({ activeKey: key, session: v.sessions[key] ?? null, config: profile.config })
    }
  }
  function add(name: string) {
    const v = read()
    if (v.profiles.filter((p) => !p.temporary).length >= 32) {
      throw new Error('最多 32 个启动配置')
    }
    const profile = {
      key: createNonSecureContextUuid(),
      name,
      config: { ...blank, pom: v.config.pom }
    }
    update({
      profiles: [...v.profiles, profile],
      activeKey: profile.key,
      config: profile.config,
      session: null
    })
  }
  function change(patch: Partial<JavaRunProfile>) {
    const v = read()
    const profiles = v.profiles.map((p) => (p.key === v.activeKey ? { ...p, ...patch } : p))
    update({ profiles, config: patch.config ?? v.config })
  }
  return {
    select,
    add,
    selectMain(name: string, pom: string, mainClass: string, springBoot: boolean) {
      const v = read()
      const profiles = v.profiles.filter((p) => !isDefaultRunProfile(p) || v.sessions[p.key])
      if (profiles.filter((p) => !p.temporary).length >= 32) {
        throw new Error('最多 32 个启动配置')
      }
      const key = createNonSecureContextUuid()
      const config: JavaRunConfig = springBoot
        ? { ...blank, pom, bootMainClass: mainClass }
        : { ...blank, pom, kind: 'main', mainClass }
      update({
        profiles: [...profiles, { key, name, config }],
        activeKey: key,
        config,
        session: null
      })
    },
    rename: (name: string) => change({ name }),
    update: (patch: Partial<JavaRunConfig>) => change({ config: { ...read().config, ...patch } }),
    remove() {
      const v = read()
      if (
        (!v.profiles.find((p) => p.key === v.activeKey)?.temporary &&
          v.profiles.filter((p) => !p.temporary).length === 1) ||
        (v.session && !['failed', 'stopped'].includes(v.session.status))
      ) {
        return
      }
      const profiles = v.profiles.filter((p) => p.key !== v.activeKey)
      const sessions = { ...v.sessions }
      delete sessions[v.activeKey]
      const first = profiles[0]
      update({
        profiles,
        sessions,
        activeKey: first.key,
        config: first.config,
        session: sessions[first.key] ?? null
      })
    },
    watch(raw: string) {
      const expression = raw.trim()
      if (!expression || expression.length > 1024) {
        return
      }
      const { watches } = read()
      if (watches.includes(expression)) {
        update({ watches: watches.filter((w) => w !== expression) })
      } else if (watches.length < 24) {
        update({ watches: [...watches, expression] })
      } else {
        toast.error('最多添加 24 个监视表达式')
      }
    }
  }
}
export function selectTest(
  view: JavaRunView,
  pom: string,
  selector: string,
  update: (p: Partial<JavaRunView>) => void
) {
  const existing = view.profiles.find(
    (p) => p.config.kind === 'junit' && p.config.pom === pom && p.config.test === selector
  )
  if (existing) {
    view.select(existing.key)
    return
  }
  const sessions = { ...view.sessions }
  const profiles = [...view.profiles]
  const temporary = profiles.filter((p) => p.temporary)
  if (temporary.length >= 8) {
    const old = temporary.find(
      (p) => !sessions[p.key] || ['failed', 'stopped'].includes(sessions[p.key].status)
    )
    if (!old) {
      throw new Error('请先停止正在运行的测试')
    }
    profiles.splice(profiles.indexOf(old), 1)
    delete sessions[old.key]
  }
  const key = createNonSecureContextUuid()
  const config: JavaRunConfig = { ...blank, kind: 'junit', pom, test: selector }
  profiles.push({ key, config, name: selector.split('.').at(-1) ?? selector, temporary: true })
  update({ profiles, sessions, activeKey: key, session: null, config })
}
export function flatten(module: MavenModule): MavenModule[] {
  return [module, ...module.modules.flatMap(flatten)]
}
export function defaultPom(roots: MavenModule[]): string {
  const modules = roots.flatMap(flatten).filter((m) => m.packaging !== 'pom')
  return (
    (
      modules.find((m) => m.plugins.includes('spring-boot-maven-plugin')) ??
      modules.find((m) =>
        m.dependencies.some((dep) => dep.startsWith('org.springframework.boot:'))
      ) ??
      modules[0]
    )?.pom ?? ''
  )
}
export function loadPoints(key: string): JavaBreakpoint[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(data)) {
      return data
        .filter(
          (p) => typeof p?.relativePath === 'string' && Number.isInteger(p.line) && p.line > 0
        )
        .slice(0, 512)
    }
  } catch {}
  return []
}

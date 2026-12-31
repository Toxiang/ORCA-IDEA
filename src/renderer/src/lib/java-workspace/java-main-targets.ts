import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { JavaMainClass } from '../../../../shared/java-navigation/java-tools'
import type {
  JavaRunConfig,
  JavaRunProfile,
  JavaRunView
} from '../../../../shared/java-navigation/java-run'
import type { JavaWorkspaceView, MavenModule } from './use-java-workspace'
import { useTranslate } from '@/i18n/use-translate'
import { isDefaultRunProfile } from './java-run-profiles'

export type JavaMainTarget = JavaMainClass & { pom: string; name: string; key: string }

export function mainClassOf(config: JavaRunConfig): string {
  if (config.kind === 'main') {
    return config.mainClass?.trim() ?? ''
  }
  return !config.kind || config.kind === 'boot' ? (config.bootMainClass?.trim() ?? '') : ''
}

export function targetProfile(target: JavaMainTarget, profiles: JavaRunProfile[]) {
  return profiles.find(
    (p) => p.config.pom === target.pom && mainClassOf(p.config) === target.mainClass
  )
}

function toTargets(classes: JavaMainClass[], modules: MavenModule[]) {
  const targets: JavaMainTarget[] = []
  const seen = new Set<string>()
  for (const module of modules) {
    const dir = module.pom.split('/').slice(0, -1).join('/')
    for (const entry of classes) {
      if (entry.module !== dir) {
        continue
      }
      const key = JSON.stringify([module.pom, entry.mainClass])
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      targets.push({
        ...entry,
        key,
        pom: module.pom,
        name: entry.mainClass.split('.').at(-1) ?? entry.mainClass
      })
    }
  }
  return targets.sort(
    (a, b) =>
      Number(b.springBoot) - Number(a.springBoot) ||
      a.pom.localeCompare(b.pom) ||
      a.mainClass.localeCompare(b.mainClass)
  )
}

function useJavaMainTargets(java: JavaWorkspaceView, modules: MavenModule[]) {
  const { worktreeId, projectRoot, authorized, supported, config } = java
  const [result, setResult] = useState<{ modules: MavenModule[]; targets: JavaMainTarget[] }>()
  const enabled = supported && authorized && config.mode === 'java'
  useEffect(() => {
    const runnable = modules.filter((m) => m.packaging !== 'pom')
    const api = window.api.javaNavigation
    if (!api || !enabled || !worktreeId || !runnable.length) {
      return
    }
    let disposed = false
    void api
      .spring({
        id: createNonSecureContextUuid(),
        worktreeId,
        projectRoot,
        executionHostId: 'local',
        action: 'scan',
        poms: runnable.map((m) => m.pom)
      })
      .then(({ mainClasses }) => {
        if (!disposed) {
          setResult({ modules, targets: toTargets(mainClasses ?? [], runnable) })
        }
      })
      .catch((error) => {
        if (!disposed) {
          toast.error(error instanceof Error ? error.message : String(error))
        }
      })
    return () => {
      disposed = true
    }
  }, [enabled, modules, projectRoot, worktreeId])
  return enabled && result?.modules === modules ? result.targets : []
}

export function useRunSelection(java: JavaWorkspaceView, modules: MavenModule[], run: JavaRunView) {
  const t = useTranslate()
  const targets = useJavaMainTargets(java, modules)
  const current = run.profiles.find((profile) => profile.key === run.activeKey)
  const automatic = isDefaultRunProfile(current) && !run.session
  const selected = automatic ? targets[0] : undefined
  const nameFor = (target: JavaMainTarget) => {
    const duplicates = targets.filter((entry) => entry.name === target.name)
    if (duplicates.length < 2) {
      return target.name
    }
    return duplicates.some((entry) => entry.key !== target.key && entry.module === target.module)
      ? `${target.name} · ${target.relativePath}`
      : `${target.name} · ${target.module || target.mainClass}`
  }
  const className = mainClassOf(run.config).split('.').at(-1)
  const profileName = current?.name ?? t('javaRun.tools.profile', 'Select configuration')
  const profileLabel = selected
    ? nameFor(selected)
    : automatic
      ? t('javaRun.launch.noMain', 'Select a run configuration')
      : className && profileName !== className && !profileName.startsWith(`${className} ·`)
        ? `${className} · ${profileName}`
        : profileName
  function choose(target: JavaMainTarget) {
    const existing = targetProfile(target, run.profiles)
    if (existing) {
      run.select(existing.key)
    } else {
      run.selectMain(nameFor(target), target.pom, target.mainClass, target.springBoot)
    }
  }
  async function start(debug: boolean) {
    if (selected) {
      choose(selected)
    }
    await run.start(debug)
  }
  const editConfig: JavaRunConfig = selected
    ? {
        ...run.config,
        pom: selected.pom,
        kind: selected.springBoot ? 'boot' : 'main',
        mainClass: selected.springBoot ? undefined : selected.mainClass,
        bootMainClass: selected.springBoot ? selected.mainClass : undefined
      }
    : run.config
  const editName = automatic ? (selected ? nameFor(selected) : '') : (current?.name ?? '')
  return {
    current,
    targets,
    automatic,
    selected,
    profileLabel,
    start,
    choose,
    editName,
    editConfig
  }
}

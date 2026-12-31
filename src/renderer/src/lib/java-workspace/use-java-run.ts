import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { resolveRuntimePath } from '../../../../shared/file-access/cross-platform-path'
import type {
  JavaBreakpoint,
  JavaRunView,
  JavaRunSession
} from '../../../../shared/java-navigation/java-run'
import { useAppStore } from '@/store'
import { openMavenProblem } from '@/components/java-workspace/maven-problem-location'
import { useJavaWorkspace } from './use-java-workspace'
import { javaWorkspace } from './workspace-state'
import { livePoints } from './java-live-points'
import { observeHotSwap } from './java-auto-reload'
import {
  selectTest,
  flatten,
  defaultPom,
  loadPoints,
  profileActions,
  readProfiles,
  saveProfiles
} from './java-run-profiles'
import { reactorFor } from './maven-model'
import { createJavaCoverageActions } from './java-coverage-actions'
import { createJavaDebugActions, createJavaDebugQueries } from './java-debug-run-actions'

const states = new Map<string, ReturnType<typeof createRun>>()
function createRun(key: string, worktreeId: string, projectRoot: string) {
  const live = livePoints()
  const scope = { worktreeId, projectRoot, executionHostId: 'local' }
  const listeners = new Set<() => void>()
  const api = window.api?.javaNavigation
  const settingsKey = `${key}:profiles`
  const initial = readProfiles(settingsKey)
  const read = (): JavaRunView => view
  const coverageActions = createJavaCoverageActions({
    read,
    set,
    api,
    worktreeId,
    projectRoot
  })
  const debugActions = createJavaDebugActions({
    key,
    getView: read,
    set,
    pushConfig: () => pushConfig()
  })
  const debugQueries = createJavaDebugQueries({ scope, api, getView: read })
  let view: JavaRunView = {
    ...initial,
    ...profileActions(read, set),
    ...coverageActions,
    ...debugActions,
    ...debugQueries,
    sessions: {},
    config:
      initial.profiles.find((p) => p.key === initial.activeKey)?.config ??
      initial.profiles[0].config,
    session: null,
    breakpoints: loadPoints(key),
    exceptions(rule) {
      set({ rule })
      points(view.breakpoints)
    },
    mute() {
      set({ muted: !view.muted })
      points(view.breakpoints)
    },
    relocate(path, moved) {
      points([...view.breakpoints.filter((p) => p.relativePath !== path), ...moved], path)
    },
    changePoint(point) {
      points(
        view.breakpoints.map((p) =>
          p.line === point.line && p.relativePath === point.relativePath ? point : p
        )
      )
    },
    async test(pom, selector, debug) {
      selectTest(view, pom, selector, set)
      await start(debug)
    },
    reveal,
    toggle,
    start
  }
  function set(patch: Partial<JavaRunView>): void {
    view = { ...view, ...patch }
    if (patch.activeKey || patch.profiles || patch.watches || patch.rule) {
      saveProfiles(settingsKey, view)
    }
    for (const notify of listeners) {
      notify()
    }
  }
  async function reveal(relativePath: string, line: number): Promise<void> {
    const host = useAppStore.getState().activeWorkspaceExecutionHostId
    if (!relativePath.endsWith('.java') || (host && host !== 'local') || line < 1) {
      return
    }
    const filePath = resolveRuntimePath(projectRoot, relativePath)
    await openMavenProblem({ filePath, line, column: 1, message: '' }, worktreeId, host)
  }
  function toggle(relativePath: string, line: number): void {
    const normalized = relativePath.replaceAll('\\', '/')
    const list = view.breakpoints.filter((p) => p.relativePath !== normalized || p.line !== line)
    if (list.length === view.breakpoints.length) {
      if (list.length >= 512) {
        toast.error('最多设置 512 个断点')
        return
      }
      list.push({ relativePath: normalized, line })
    }
    points(list)
  }
  function points(list: JavaBreakpoint[], moved?: string) {
    const old = view.breakpoints
    set({ breakpoints: list })
    try {
      localStorage.setItem(key, JSON.stringify(list))
    } catch (e) {
      toast.error(String(e))
    }
    pushConfig(moved, old)
  }
  function pushConfig(moved?: string, old?: JavaBreakpoint[]) {
    for (const session of Object.values(view.sessions)) {
      if (api && session.debug && !['failed', 'stopped'].includes(session.status)) {
        void api
          .control({
            ...scope,
            id: session.id,
            action: 'breakpoints',
            breakpoints: view.muted
              ? []
              : live.forSession(session.id, view.breakpoints, moved, old),
            rule: view.rule,
            fieldWatchpoints: view.fieldWatchpoints,
            methodBreakpoints: view.methodBreakpoints
          })
          .catch((e) => toast.error(String(e)))
      }
    }
  }
  async function start(debug: boolean): Promise<void> {
    const java = javaWorkspace(worktreeId, projectRoot).read()
    if (!api || !java.supported || java.config.mode !== 'java' || !java.authorized || !java.model) {
      throw new Error('请先授权本地 Java 工程')
    }
    if (view.session && !['failed', 'stopped'].includes(view.session.status)) {
      return
    }
    const profile = view.activeKey
    const config = view.config
    const roots = java.model.roots
    const pom = config.pom || defaultPom(roots) || roots[0]?.pom || ''
    const reactor = reactorFor(roots, pom)
    const modulePoms = roots
      .filter((m) => m.pom === reactor)
      .flatMap(flatten)
      .map((m) => m.pom)
    if (config.kind !== 'attach' && (!pom || !modulePoms.includes(pom))) {
      throw new Error('请选择启动模块')
    }
    const id = createNonSecureContextUuid()
    const session: JavaRunSession = {
      id,
      debug,
      kind: config.kind,
      pom,
      output: '',
      status: 'building',
      frames: [],
      variables: [],
      frame: 0
    }
    function publish(next: JavaRunSession) {
      set({
        sessions: { ...view.sessions, [profile]: next },
        ...(view.activeKey === profile ? { session: next } : {})
      })
    }
    publish(session)
    const automatic =
      debug && (!config.kind || config.kind === 'boot' || config.kind === 'main')
        ? observeHotSwap(worktreeId, projectRoot, profile, id, read, (compile) =>
            api.control({ ...scope, id, action: compile ? 'reload' : 'applyClasses' })
          )
        : undefined
    const off = api.onRun((next) => {
      if (next.id !== id) {
        return
      }
      if (next.status === 'failed' || next.status === 'stopped') {
        off()
        automatic?.()
      }
      const paused = next.status === 'paused' && view.sessions[profile]?.pauseId !== next.pauseId
      const rebind = live.changed(next, view.sessions[profile])
      publish(next)
      if (rebind) {
        points(view.breakpoints)
      }
      if (paused && view.activeKey !== profile) {
        toast(`${view.profiles.find((p) => p.key === profile)?.name} · 已暂停`, {
          action: { label: '查看', onClick: () => view.select(profile) }
        })
      }
      if (view.activeKey !== profile) {
        return
      }
      const frame = next.frames[next.frame]
      if (
        paused &&
        frame?.relativePath &&
        javaWorkspace(worktreeId, projectRoot).read().config.mode === 'java'
      ) {
        void reveal(frame.relativePath, frame.line).catch((e) => toast.error(String(e)))
      }
    })
    try {
      await api.launch({
        ...scope,
        id,
        debug,
        profile,
        rule: view.rule,
        launch: { ...config, pom },
        config: { ...java.config, javaHome: config.javaHome?.trim() || java.config.javaHome },
        reactor,
        modulePoms,
        breakpoints: view.muted ? [] : view.breakpoints,
        fieldWatchpoints: view.fieldWatchpoints,
        methodBreakpoints: view.methodBreakpoints
      })
    } catch (e) {
      off()
      automatic?.()
      publish({ ...session, status: 'failed', output: String(e) })
      throw e
    }
  }
  return {
    read: () => view,
    subscribe: (notify: () => void) => {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    }
  }
}

export function javaRunState(worktreeId: string, root: string) {
  const key = JSON.stringify(['orca.java.run.v1', 'local', worktreeId, root])
  let state = states.get(key)
  if (!state) {
    state = createRun(key, worktreeId, root)
    states.set(key, state)
  }
  return state
}

export function useJavaRun(): JavaRunView {
  const java = useJavaWorkspace()
  const state = javaRunState(
    java.supported ? (java.worktreeId ?? '') : '',
    java.supported ? java.projectRoot : ''
  )
  const view = useSyncExternalStore(state.subscribe, state.read)
  return java.model ? { ...view, defaultPom: defaultPom(java.model.roots) } : view
}

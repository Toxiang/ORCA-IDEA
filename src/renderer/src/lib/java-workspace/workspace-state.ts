import type {
  JavaWorkspaceConfig,
  JavaWorkspaceView,
  MavenBuild,
  MavenModule
} from '../../../../shared/java-navigation/java-workspace'
import type { JavaNavigationSessionArgs } from '../../../../shared/java-navigation/java-navigation-contract'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { mavenModel, reactorFor } from './maven-model'
import { pollAuthorizedJavaNavigation } from '../editor/navigation/java-navigation-activation'
import {
  getJavaNavigationStatusSnapshot,
  setActiveJavaNavigationStatus
} from '../editor/navigation/java-navigation-status'

const defaults: JavaWorkspaceConfig = {
  mode: 'general',
  javaHome: '',
  mavenSource: 'auto',
  mavenHome: '',
  settingsFile: '',
  localRepository: '',
  pom: '',
  profiles: [],
  offline: false,
  skipTests: false,
  updateSnapshots: false
}
const controllers = new Map<string, ReturnType<typeof controller>>()

function readConfig(key: string): JavaWorkspaceConfig {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (value?.mode === 'general' || value?.mode === 'java') {
      return { ...defaults, ...value }
    }
  } catch {}
  return defaults
}

function controller(args: JavaNavigationSessionArgs, key: string, supported: boolean) {
  const listeners = new Set<() => void>()
  const api = window.api?.javaNavigation
  let generation = 0
  let lastRun: Parameters<JavaWorkspaceView['run']> | undefined
  let current: JavaWorkspaceView = {
    worktreeId: args.worktreeId || null,
    projectRoot: args.projectRoot,
    supported,
    config: supported ? readConfig(key) : defaults,
    model: null,
    loading: false,
    error: null,
    authorized: false,
    build: null,
    update,
    authorize,
    refresh: () => refresh(true),
    run,
    cancel,
    rerun: async () => {
      if (lastRun) {
        await run(...lastRun)
      }
    }
  }
  function set(patch: Partial<JavaWorkspaceView>): void {
    current = { ...current, ...patch }
    for (const listener of listeners) {
      listener()
    }
  }
  function fail(error: unknown): void {
    set({ error: error instanceof Error ? error.message : String(error) })
  }
  async function refresh(refreshIndex = false): Promise<void> {
    if (!api || !supported || current.config.mode !== 'java') {
      return
    }
    const token = ++generation
    const config = current.config
    set({ loading: true, error: null })
    try {
      const [inspection, status] = await Promise.all([
        api.inspect({ ...args, config, refreshIndex }),
        api.status(args)
      ])
      if (token !== generation) {
        return
      }
      set({ model: mavenModel(inspection, config.profiles), authorized: !!status.authorized })
      if (status.authorized) {
        const state = await api.ensure(args)
        const nav = getJavaNavigationStatusSnapshot()
        if (token === generation && nav.worktreeId === args.worktreeId && nav.key) {
          setActiveJavaNavigationStatus(state, nav.key, args.worktreeId)
          if (state.state === 'starting' || state.state === 'importing') {
            void pollAuthorizedJavaNavigation(api, args, nav.key, args.worktreeId)
          }
        }
      }
    } catch (error) {
      if (generation === token) {
        fail(error)
      }
    } finally {
      if (generation === token) {
        set({ loading: false })
      }
    }
  }

  function update(patch: Partial<JavaWorkspaceConfig>): void {
    if (!supported) {
      return
    }
    const config = { ...current.config, ...patch }
    try {
      localStorage.setItem(key, JSON.stringify(config))
    } catch (error) {
      fail(error)
      return
    }
    ++generation
    set({
      config,
      loading: false,
      error: null,
      ...(config.mode === 'general' ? { model: null } : {})
    })
    if (config.mode === 'java') {
      void refresh()
    }
  }
  async function authorize(): Promise<void> {
    if (!api || !supported) {
      return
    }
    try {
      const status = await api.setAuthorization({ ...args, authorized: true })
      if (!status.authorized) {
        throw new Error(status.reason)
      }
      set({ authorized: true })
      await refresh()
    } catch (error) {
      fail(error)
    }
  }
  async function run(goals: string, pom?: string, alsoMake = false): Promise<void> {
    if (
      !supported ||
      !api ||
      current.build?.status === 'running' ||
      current.config.mode !== 'java'
    ) {
      return
    }
    const selection = pom || current.model?.roots[0]?.pom || current.config.pom
    if (!selection || !current.authorized) {
      fail('请选择 POM 并授权工程')
      return
    }
    const id = createNonSecureContextUuid()
    const roots = current.model?.roots ?? []
    const reactor = reactorFor(roots, selection)
    const collect = (node: MavenModule): string[] => [node.pom, ...node.modules.flatMap(collect)]
    const modulePoms = roots.filter((node) => node.pom === reactor).flatMap(collect)
    lastRun = [goals, selection, alsoMake]
    const build: MavenBuild = {
      id,
      command: goals,
      startedAt: Date.now(),
      output: '',
      status: 'running',
      problems: []
    }
    set({ build, error: null })
    const off = api.onBuild((progress) => {
      if (progress.id === id && current.build?.id === id) {
        set({ build: progress })
      }
    })
    try {
      const result = await api.build({
        ...args,
        id,
        config: current.config,
        goals,
        pom: selection,
        reactor,
        modulePoms,
        alsoMake
      })
      set({ build: result })
    } catch (error) {
      const output = error instanceof Error ? error.message : String(error)
      set({ build: { ...build, output, status: 'failed', endedAt: Date.now() }, error: output })
    } finally {
      off()
    }
  }
  async function cancel(): Promise<void> {
    if (current.build?.status === 'running') {
      try {
        await api?.cancelBuild({ ...args, id: current.build.id })
      } catch (error) {
        fail(error)
      }
    }
  }
  return {
    read: () => current,
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    load: () => {
      if (!current.model && !current.loading && !current.error) {
        void refresh()
      }
    },
    syncStatus: () => {
      const nav = getJavaNavigationStatusSnapshot()
      if (
        nav.worktreeId === args.worktreeId &&
        nav.status?.authorized !== undefined &&
        nav.status.authorized !== current.authorized
      ) {
        set({ authorized: nav.status.authorized })
        if (current.authorized && !current.loading) {
          void refresh()
        }
      }
    }
  }
}
export function javaWorkspace(worktreeId: string, projectRoot: string, supported = true) {
  const key = JSON.stringify([
    'orca.java.workspace.v1',
    supported ? 'local' : 'unsupported',
    worktreeId,
    projectRoot
  ])
  let state = controllers.get(key)
  if (!state) {
    state = controller({ worktreeId, projectRoot, executionHostId: 'local' }, key, supported)
    controllers.set(key, state)
  }
  return state
}

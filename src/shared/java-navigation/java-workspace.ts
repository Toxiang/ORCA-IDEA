export type JavaWorkspaceConfig = {
  mode: 'general' | 'java'
  javaHome: string
  mavenSource: 'auto' | 'wrapper' | 'system' | 'custom'
  mavenHome: string
  settingsFile: string
  localRepository: string
  pom: string
  profiles: string[]
  offline: boolean
  skipTests: boolean
  updateSnapshots: boolean
}

export type MavenModule = {
  name: string
  pom: string
  packaging: string
  plugins: string[]
  dependencies: string[]
  repositories: string[]
  modules: MavenModule[]
}
export type JavaToolchain = {
  jdks: { home: string; version: string }[]
  mavenHome: string
  mavenVersion: string
  wrapper: boolean
  settingsFile: string
  settingsExists: boolean
  localRepository: string
  invalidRepository: boolean
  pom: string
}
export type MavenModel = {
  toolchain?: JavaToolchain
  roots: MavenModule[]
  profiles: string[]
  javaHome: string
  javaVersion: string
  mavenPath: string
  warnings: string[]
}
export type MavenProblem = { filePath: string; line: number; column: number; message: string }
export type MavenBuild = {
  id: string
  status: 'running' | 'success' | 'failed' | 'cancelled'
  command: string
  output: string
  problems: MavenProblem[]
  tests?: { total: number; failed: number; skipped: number }
  startedAt: number
  endedAt?: number
  exitCode?: number
}
export type JavaWorkspaceView = {
  worktreeId: string | null
  projectRoot: string
  supported: boolean
  config: JavaWorkspaceConfig
  update: (patch: Partial<JavaWorkspaceConfig>) => void
  model: MavenModel | null
  loading: boolean
  error: string | null
  authorized: boolean
  authorize: () => Promise<void>
  refresh: () => Promise<void>
  build: MavenBuild | null
  run: (goals: string, pom?: string, alsoMake?: boolean) => Promise<void>
  cancel: () => Promise<void>
  rerun: () => Promise<void>
}

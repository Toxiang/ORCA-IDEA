import type { MavenOptions } from './java-tools'
export type JavaRunConfig = {
  rememberArgs?: boolean
  kind?: 'boot' | 'main' | 'junit' | 'attach'
  mainClass?: string
  bootMainClass?: string
  javaHome?: string
  env?: string
  cwd?: string
  beforeLaunch?: string
  test?: string
  /** Run Maven JUnit with the optional JaCoCo agent/report. */
  coverage?: boolean
  host?: string
  port?: number
  reloadMode?: 'manual' | 'ask' | 'auto'
  pom: string
  profiles: string
  vmArgs: string
  args: string
}
export type JavaBreakpoint = {
  relativePath: string
  line: number
  condition?: string
  hit?: number
  log?: string
  disabled?: boolean
}
export type JavaExceptionRule = { mode: 'off' | 'caught' | 'uncaught' | 'all'; name: string }
export type JavaFieldWatchMode = 'write' | 'read' | 'readWrite'
export type JavaFieldWatchpoint = {
  id: string
  className: string
  fieldName: string
  mode: JavaFieldWatchMode
  enabled?: boolean
}
export type JavaMethodBreakpoint = {
  id: string
  className: string
  methodName: string
  signature: string
  entry: boolean
  exit: boolean
  enabled?: boolean
}
export type JavaDebugHitKind = 'field-write' | 'field-read' | 'method-entry' | 'method-exit'
export type JavaDebugHit = {
  kind: JavaDebugHitKind
  className: string
  memberName: string
  signature?: string
  oldValue?: string
  newValue?: string
}
export type JavaSpecialBinding = {
  id: string
  status: 'pending' | 'bound' | 'unsupported'
  detail?: string
}
export type JavaTestResult = {
  suite: string
  name: string
  state: 'passed' | 'skipped' | 'failed'
  detail?: string
  source?: { relativePath: string; line: number }
}
export type JavaCoverageLine = {
  /** 1-based source line. */
  line: number
  /** JaCoCo instruction counter `ci`; not a test invocation count. */
  coveredInstructions: number
  branchesTotal: number
  branchesCovered: number
}
export type JavaCoverageFile = {
  /** Workspace-relative POSIX path. */
  relativePath: string
  lines: JavaCoverageLine[]
  linesTotal: number
  linesCovered: number
  branchesTotal: number
  branchesCovered: number
  sourceMtimeMs: number
  sourceSize: number
}
export type JavaCoverageTotals = {
  linesTotal: number
  linesCovered: number
  branchesTotal: number
  branchesCovered: number
}
export type JavaCoverageReport = {
  runner: 'JaCoCo'
  generatedAt: number
  hasBranches: boolean
  totals: JavaCoverageTotals
  files: JavaCoverageFile[]
  unmappedFiles?: number
  stale?: boolean
  staleFiles?: string[]
  missingFiles?: string[]
}
export type JavaCoverageNotice =
  | 'tool-missing'
  | 'report-missing'
  | 'parse-failed'
  | 'tests-failed'
  | 'no-tests'
  | 'unavailable'
export type JavaCoverageCheckFile = {
  relativePath: string
  mtimeMs: number
  size: number
}
export type JavaCoverageCheckRequest = Pick<
  JavaLaunch,
  'worktreeId' | 'projectRoot' | 'executionHostId' | 'id'
> & {
  files: JavaCoverageCheckFile[]
}
export type JavaCoverageCheckResult = {
  stale: boolean
  changed: string[]
  missing: string[]
}
export type JavaRunProfile = {
  key: string
  name: string
  config: JavaRunConfig
  temporary?: boolean
}
export type JavaFrame = { name: string; relativePath?: string; line: number }
export type JavaVariable = {
  name: string
  value: string
  ref?: number
  objectId?: string
  ownerType?: string
  fieldName?: string
  declaredType?: string
  target?: string
}
export type JavaVariablePage = { variables: JavaVariable[]; more: boolean }
export type JavaReload = { status: 'running' | 'success' | 'failed'; message: string }
export type JavaRunSession = {
  id: string
  debug: boolean
  pom: string
  status: 'building' | 'starting' | 'running' | 'paused' | 'stopping' | 'stopped' | 'failed'
  output: string
  kind?: JavaRunConfig['kind']
  results?: JavaTestResult[]
  coverage?: JavaCoverageReport
  coverageNotice?: JavaCoverageNotice
  coverageDetail?: string
  threads?: string[]
  threadIndex?: number
  targets?: string[]
  reason?: string
  thread?: string
  frames: JavaFrame[]
  frame: number
  variables: JavaVariable[]
  bound?: string[]
  specials?: JavaSpecialBinding[]
  hit?: JavaDebugHit
  pauseId?: number
  reload?: JavaReload
}
export type JavaRunAction =
  | 'stop'
  | 'pause'
  | 'continue'
  | 'stepInto'
  | 'stepOver'
  | 'stepOut'
  | 'frame'
  | 'thread'
  | 'smart'
export type JavaRunView = {
  defaultPom?: string
  activeKey: string
  profiles: JavaRunProfile[]
  sessions: Record<string, JavaRunSession>
  add: (name: string) => void
  selectMain: (name: string, pom: string, mainClass: string, springBoot: boolean) => void
  rename: (name: string) => void
  remove: () => void
  select: (key: string) => void
  watches: string[]
  watch: (expression: string) => void
  fieldWatchpoints: JavaFieldWatchpoint[]
  methodBreakpoints: JavaMethodBreakpoint[]
  addFieldWatchpoint: (point: Omit<JavaFieldWatchpoint, 'id'>) => void
  removeFieldWatchpoint: (id: string) => void
  addMethodBreakpoint: (point: Omit<JavaMethodBreakpoint, 'id'>) => void
  removeMethodBreakpoint: (id: string) => void
  objectMarks: Record<string, string>
  markObject: (sessionId: string, objectId: string, label: string) => void
  unmarkObject: (sessionId: string, objectId: string) => void
  pinnedFields: string[]
  togglePinnedField: (ownerType: string, fieldName: string) => void
  rule: JavaExceptionRule
  exceptions: (rule: JavaExceptionRule) => void
  muted?: boolean
  mute: () => void
  relocate: (path: string, points: JavaBreakpoint[]) => void
  changePoint: (point: JavaBreakpoint) => void
  test: (pom: string, selector: string, debug: boolean) => Promise<void>
  expand: (ref: number, offset?: number) => Promise<JavaVariablePage>
  evaluate: (expression: string) => Promise<JavaVariable>
  modify: (request: JavaDebugModifyInput) => Promise<JavaDebugModifyResult>
  checkCoverage: () => Promise<void>
  invalidateCoverage: (relativePath?: string) => void
  reload: () => Promise<void>
  config: JavaRunConfig
  update: (patch: Partial<JavaRunConfig>) => void
  session: JavaRunSession | null
  breakpoints: JavaBreakpoint[]
  toggle: (relativePath: string, line: number) => void
  start: (debug: boolean) => Promise<void>
  control: (action: JavaRunAction, frame?: number) => Promise<void>
  reveal: (relativePath: string, line: number) => Promise<void>
}
export type JavaLaunch = MavenOptions & {
  id: string
  debug: boolean
  profile: string
  rule: JavaExceptionRule
  launch: JavaRunConfig
  reactor: string
  modulePoms: string[]
  breakpoints: JavaBreakpoint[]
  fieldWatchpoints?: JavaFieldWatchpoint[]
  methodBreakpoints?: JavaMethodBreakpoint[]
}
export type JavaControl = Pick<
  JavaLaunch,
  'worktreeId' | 'projectRoot' | 'executionHostId' | 'id'
> & {
  action: JavaRunAction | 'breakpoints' | 'reload' | 'applyClasses'
  rule?: JavaExceptionRule
  frame?: number
  breakpoints?: JavaBreakpoint[]
  fieldWatchpoints?: JavaFieldWatchpoint[]
  methodBreakpoints?: JavaMethodBreakpoint[]
}
export type JavaDebugQuery = Pick<
  JavaControl,
  'worktreeId' | 'projectRoot' | 'executionHostId' | 'id'
> & { pauseId: number } & (
    | { action: 'expand'; ref: number; offset: number }
    | { action: 'evaluate'; expression: string }
  )
export type JavaDebugModifyRequest = Pick<
  JavaControl,
  'worktreeId' | 'projectRoot' | 'executionHostId' | 'id'
> & { pauseId: number; target: string; value: string }
export type JavaDebugModifyInput = {
  sessionId: string
  pauseId: number
  target: string
  value: string
}
export type JavaDebugModifyResult = { oldValue: string; newValue: string; typeName?: string }
export type JavaRunApi = {
  debugQuery: (request: JavaDebugQuery) => Promise<JavaVariablePage>
  debugModify: (request: JavaDebugModifyRequest) => Promise<JavaDebugModifyResult>
  launch: (request: JavaLaunch) => Promise<void>
  control: (request: JavaControl) => Promise<void>
  coverageCheck: (request: JavaCoverageCheckRequest) => Promise<JavaCoverageCheckResult>
  onRun: (callback: (session: JavaRunSession) => void) => () => void
}

import type { JavaWorkspaceConfig, MavenBuild, MavenModel } from './java-workspace'
import type { JavaRunApi } from './java-run'
import type {
  JavaNavigationSessionArgs,
  JavaNavigationQueryRequest,
  JavaNavigationRange
} from './java-navigation-contract'

export const JAVA_TOOLS = {
  spring: 'javaTools:spring',
  launch: 'javaTools:launch',
  control: 'javaTools:control',
  coverageCheck: 'javaTools:coverageCheck',
  debugQuery: 'javaTools:debugQuery',
  debugModify: 'javaTools:debugModify',
  runState: 'javaTools:runState',
  inspect: 'javaTools:inspect',
  build: 'javaTools:build',
  progress: 'javaTools:progress',
  cancel: 'javaTools:cancel',
  edit: 'javaTools:edit'
} as const
export type MavenInspection = Omit<MavenModel, 'roots' | 'profiles'> & {
  poms: { pom: string; xml: string }[]
}
export type MavenOptions = JavaNavigationSessionArgs & {
  config: JavaWorkspaceConfig
  previewOnly?: boolean
  refreshIndex?: boolean
}
export type MavenRun = MavenOptions & {
  id: string
  goals: string
  pom: string
  reactor: string
  modulePoms: string[]
  alsoMake: boolean
}
export type JavaEditorRequest = JavaNavigationQueryRequest & {
  operation: 'completion' | 'diagnostics' | 'close' | 'rename' | 'format' | 'quickfix' | 'imports'
  newName?: string
}
export type JavaTextEdit = { range: JavaNavigationRange; newText: string }
export type JavaProposal = {
  label: string
  kind?: number
  detail?: string
  insertText?: string
  sortText?: string
  filterText?: string
  textEdit?: JavaTextEdit
  additionalTextEdits?: JavaTextEdit[]
  insertTextFormat?: number
}
export type JavaDiagnostic = {
  code?: string | number
  source?: string
  range: JavaNavigationRange
  message: string
  severity?: number
}
export type JavaFileEdits = {
  filePath: string
  relativePath: string
  before: string
  edits: JavaTextEdit[]
}
export type JavaFix = { title: string; files: JavaFileEdits[] }
export type JavaEditorResult = {
  fixes?: JavaFix[]
  items?: JavaProposal[]
  diagnostics?: JavaDiagnostic[]
}
export type SpringTarget = {
  filePath: string
  relativePath: string
  line: number
  column: number
  label: string
  uncertain?: boolean
}
export type SpringLookup = {
  action: 'navigate'
  poms: string[]
  relativePath: string
  text: string
  line: number
  column: number
  profiles: string
}
export type SpringRoute = {
  service?: string
  path: string
  method: string
  relativePath: string
  line: number
}
export type SpringRequest = JavaNavigationSessionArgs & { id: string } & (
    | SpringLookup
    | { action: 'scan'; poms: string[] }
    | {
        action: 'send'
        port: number
        method: string
        path: string
        body: string
        headers?: Record<string, string>
      }
    | { action: 'cancel' }
  )
export type JavaMainClass = {
  module: string
  mainClass: string
  relativePath: string
  springBoot: boolean
}
export type SpringResult = {
  targets?: SpringTarget[]
  routes?: SpringRoute[]
  mainClasses?: JavaMainClass[]
  output?: string
}
export type JavaToolsApi = JavaRunApi & {
  spring: (req: SpringRequest) => Promise<SpringResult>
  inspect: (args: MavenOptions) => Promise<MavenInspection>
  build: (args: MavenRun) => Promise<MavenBuild>
  cancelBuild: (args: JavaNavigationSessionArgs & { id: string }) => Promise<void>
  onBuild: (callback: (build: MavenBuild) => void) => () => void
  edit: (args: JavaEditorRequest) => Promise<JavaEditorResult>
}

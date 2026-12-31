import { ipcRenderer } from 'electron'
import {
  JAVA_NAVIGATION_CHANNELS,
  type JavaCallHierarchyExpandRequest,
  type JavaCallHierarchyExpandResult,
  type JavaCallHierarchyPrepareRequest,
  type JavaCallHierarchyPrepareResult,
  type JavaNavigationAuthorizationRequest,
  type JavaNavigationCancelRequest,
  type JavaNavigationQueryRequest,
  type JavaNavigationQueryResult,
  type JavaNavigationSessionArgs,
  type JavaNavigationStatus
} from '../../../shared/java-navigation/java-navigation-contract'
import type { PreloadApi } from '../../api-types'

import { JAVA_TOOLS, type JavaToolsApi } from '../../../shared/java-navigation/java-tools'
import type { MavenBuild } from '../../../shared/java-navigation/java-workspace'
import type {
  JavaCoverageCheckRequest,
  JavaCoverageCheckResult,
  JavaRunSession
} from '../../../shared/java-navigation/java-run'
const tools: JavaToolsApi = {
  spring: (args) => ipcRenderer.invoke(JAVA_TOOLS.spring, args),
  launch: (args) => ipcRenderer.invoke(JAVA_TOOLS.launch, args),
  control: (args) => ipcRenderer.invoke(JAVA_TOOLS.control, args),
  coverageCheck: (args: JavaCoverageCheckRequest): Promise<JavaCoverageCheckResult> =>
    ipcRenderer.invoke(JAVA_TOOLS.coverageCheck, args),
  debugQuery: (args) => ipcRenderer.invoke(JAVA_TOOLS.debugQuery, args),
  debugModify: (args) => ipcRenderer.invoke(JAVA_TOOLS.debugModify, args),
  onRun(callback) {
    const listener = (_: Electron.IpcRendererEvent, session: JavaRunSession): void =>
      callback(session)
    ipcRenderer.on(JAVA_TOOLS.runState, listener)
    return () => {
      ipcRenderer.removeListener(JAVA_TOOLS.runState, listener)
    }
  },
  inspect: (args) => ipcRenderer.invoke(JAVA_TOOLS.inspect, args),
  build: (args) => ipcRenderer.invoke(JAVA_TOOLS.build, args),
  cancelBuild: (args) => ipcRenderer.invoke(JAVA_TOOLS.cancel, args),
  onBuild(callback) {
    const listener = (_: Electron.IpcRendererEvent, build: MavenBuild): void => callback(build)
    ipcRenderer.on(JAVA_TOOLS.progress, listener)
    return () => {
      ipcRenderer.removeListener(JAVA_TOOLS.progress, listener)
    }
  },
  edit: (args) => ipcRenderer.invoke(JAVA_TOOLS.edit, args)
}

export const javaNavigationApi = {
  ...tools,
  ensure: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.ensure, args),
  status: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.status, args),
  query: (args: JavaNavigationQueryRequest): Promise<JavaNavigationQueryResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.query, args),
  cancel: (args: JavaNavigationCancelRequest): Promise<void> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.cancel, args),
  stop: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.stop, args),
  setAuthorization: (args: JavaNavigationAuthorizationRequest): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.setAuthorization, args),
  prepareCallHierarchy: (
    args: JavaCallHierarchyPrepareRequest
  ): Promise<JavaCallHierarchyPrepareResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.prepareCallHierarchy, args),
  expandCallHierarchy: (
    args: JavaCallHierarchyExpandRequest
  ): Promise<JavaCallHierarchyExpandResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.expandCallHierarchy, args)
} satisfies PreloadApi['javaNavigation']

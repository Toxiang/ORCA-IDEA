import { app, ipcMain } from 'electron'
import type {
  JavaLaunch,
  JavaControl,
  JavaCoverageCheckRequest,
  JavaDebugQuery,
  JavaDebugModifyRequest
} from '../../shared/java-navigation/java-run'
import {
  JAVA_TOOLS,
  type MavenOptions,
  type MavenRun,
  type SpringRequest,
  type JavaEditorRequest
} from '../../shared/java-navigation/java-tools'
import {
  JAVA_NAVIGATION_CHANNELS,
  type JavaCallHierarchyExpandResult,
  type JavaCallHierarchyPrepareResult,
  type JavaNavigationQueryResult,
  type JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import { isFullTrustRendererSender } from '../ipc/renderer-requests/main-renderer-sender-trust'
import type { Store } from '../persistence/loading-store/store'
import type { RuntimeWorktreeLifecycleEvent } from '../runtime/workspaces/lifecycle/worktree-lifecycle-event'
import { JavaNavigationManager } from './java-navigation-manager'
import { onJavaNavigationWorkspaceRemoved } from './java-navigation-workspace-lifecycle'

function assertTrustedSender(sender: Parameters<typeof isFullTrustRendererSender>[0]): void {
  if (!isFullTrustRendererSender(sender)) {
    throw new Error('Unauthorized Java navigation request')
  }
}

type WorktreeLifecycleSource = {
  onWorktreeLifecycle?: (listener: (event: RuntimeWorktreeLifecycleEvent) => void) => () => void
}

export function registerJavaNavigationHandlers(
  store: Store,
  runtime?: WorktreeLifecycleSource
): JavaNavigationManager {
  const manager = new JavaNavigationManager({
    appPath: app.isPackaged ? app.getAppPath() : process.cwd(),
    userData: app.getPath('userData'),
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    workspaces: store
  })
  const removeWorkspaceListener = onJavaNavigationWorkspaceRemoved((event) =>
    manager.handleWorkspaceRemoved(event)
  )
  const removeLifecycleListener = runtime?.onWorktreeLifecycle?.((event) => {
    if (event.kind !== 'removed') {
      return
    }
    void manager
      .handleWorkspaceRemoved({
        hostId: event.hostId,
        worktreeIds: [event.worktreeId],
        paths: [event.path]
      })
      .catch((error: unknown) => {
        console.warn('[java-navigation] worktree removal cleanup failed', error)
      })
  })
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.ensure,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.ensure(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.status,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.status(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.query,
    async (event, args: unknown): Promise<JavaNavigationQueryResult> => {
      assertTrustedSender(event.sender)
      return manager.query(args)
    }
  )
  ipcMain.handle(JAVA_NAVIGATION_CHANNELS.cancel, (event, args: unknown): void => {
    assertTrustedSender(event.sender)
    manager.cancel(args)
  })
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.stop,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.stop(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.setAuthorization,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.setAuthorization(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.prepareCallHierarchy,
    async (event, args: unknown): Promise<JavaCallHierarchyPrepareResult> => {
      assertTrustedSender(event.sender)
      return manager.prepareCallHierarchy(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.expandCallHierarchy,
    async (event, args: unknown): Promise<JavaCallHierarchyExpandResult> => {
      assertTrustedSender(event.sender)
      return manager.expandCallHierarchy(args)
    }
  )
  ipcMain.handle(JAVA_TOOLS.debugQuery, (event, args: JavaDebugQuery) => {
    assertTrustedSender(event.sender)
    return manager.runs.query(args)
  })
  ipcMain.handle(JAVA_TOOLS.debugModify, (event, args: JavaDebugModifyRequest) => {
    assertTrustedSender(event.sender)
    return manager.runs.modify(args)
  })
  ipcMain.handle(JAVA_TOOLS.control, (event, args: JavaControl) => {
    assertTrustedSender(event.sender)
    return manager.runs.control(args)
  })
  ipcMain.handle(JAVA_TOOLS.coverageCheck, (event, args: JavaCoverageCheckRequest) => {
    assertTrustedSender(event.sender)
    return manager.runs.coverageCheck(args)
  })
  ipcMain.handle(JAVA_TOOLS.launch, async (event, args: JavaLaunch) => {
    const sender = event.sender
    assertTrustedSender(sender)
    let finished = false
    let stop: (() => void) | undefined
    const cleanup = (): void => {
      sender.removeListener('destroyed', terminate)
      sender.removeListener('render-process-gone', terminate)
      sender.removeListener('did-start-loading', terminate)
    }
    const terminate = (): void => {
      finished = true
      cleanup()
      stop?.()
    }
    sender.once('destroyed', terminate)
    sender.once('render-process-gone', terminate)
    sender.once('did-start-loading', terminate)
    try {
      stop = await manager.runs.start(args, (session) => {
        if (session.status === 'failed' || session.status === 'stopped') {
          cleanup()
        }
        if (!finished && !sender.isDestroyed()) {
          sender.send(JAVA_TOOLS.runState, session)
        }
      })
      if (finished) {
        stop()
      }
    } catch (e) {
      cleanup()
      throw e
    }
  })
  ipcMain.handle(JAVA_TOOLS.inspect, (event, args: MavenOptions) => {
    assertTrustedSender(event.sender)
    return manager.inspect(args)
  })
  ipcMain.handle(JAVA_TOOLS.spring, (event, args: SpringRequest) => {
    assertTrustedSender(event.sender)
    return manager.runs.spring(args)
  })
  ipcMain.handle(JAVA_TOOLS.edit, (event, args: JavaEditorRequest) => {
    assertTrustedSender(event.sender)
    return manager.edit(args)
  })
  ipcMain.handle(JAVA_TOOLS.cancel, (event, args: unknown) => {
    assertTrustedSender(event.sender)
    return manager.cancelBuild(args)
  })
  ipcMain.handle(JAVA_TOOLS.build, (event, args: MavenRun) => {
    assertTrustedSender(event.sender)
    return manager.build(args, (build) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send(JAVA_TOOLS.progress, build)
      }
    })
  })
  app.once('will-quit', () => {
    removeWorkspaceListener()
    removeLifecycleListener?.()
    manager.disposeAll()
  })
  return manager
}

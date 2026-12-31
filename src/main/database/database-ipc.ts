import { app, dialog, ipcMain, type WebContents } from 'electron'
import {
  DATABASE_CHANNEL,
  DATABASE_PICK,
  type DatabaseRequest,
  type DatabaseScope,
  type DatabaseResponse
} from '../../shared/database'
import { isFullTrustRendererSender } from '../ipc/renderer-requests/main-renderer-sender-trust'
import {
  canonicalizeExistingDirectory,
  isTrustedLocalWorkspace,
  type JavaNavigationWorkspaceCatalog
} from '../java-navigation/java-navigation-workspace'
import type { RuntimeWorktreeLifecycleEvent } from '../runtime/workspaces/lifecycle/worktree-lifecycle-event'
import { Connection } from './database-connection'

export function registerDatabaseHandlers(
  store: JavaNavigationWorkspaceCatalog,
  runtime: {
    onWorktreeLifecycle?: (fn: (event: RuntimeWorktreeLifecycleEvent) => void) => () => void
  }
): void {
  const connections = new Map<string, Connection>()
  const watching = new WeakSet<WebContents>()
  function watch(sender: WebContents): void {
    if (watching.has(sender)) {
      return
    }
    watching.add(sender)
    const owner = sender.id
    const close = () => {
      for (const connection of connections.values()) {
        if (connection.owner === owner) {
          connection.close()
        }
      }
    }
    sender.once('destroyed', close)
    sender.on('render-process-gone', close)
    sender.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
      if (isMainFrame && !isSameDocument) {
        close()
      }
    })
  }
  app.once('before-quit', () => {
    for (const connection of connections.values()) {
      connection.close()
    }
  })
  runtime.onWorktreeLifecycle?.((event) => {
    if (event.kind === 'removed') {
      for (const connection of connections.values()) {
        if (connection.scope.worktreeId === event.worktreeId) {
          connection.close()
        }
      }
    }
  })
  ipcMain.handle(DATABASE_PICK, async ({ sender }) => {
    if (!isFullTrustRendererSender(sender)) {
      throw new Error('Unauthorized database request.')
    }
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'SQLite', extensions: ['db', 'sqlite', 'sqlite3', 'db3'] },
        { name: '*', extensions: ['*'] }
      ]
    })
    return result.filePaths[0]
  })
  ipcMain.handle(
    DATABASE_CHANNEL,
    async (
      { sender },
      scope: DatabaseScope,
      request: DatabaseRequest
    ): Promise<DatabaseResponse> => {
      if (!isFullTrustRendererSender(sender)) {
        throw new Error('Unauthorized database request.')
      }
      const key = JSON.stringify([sender.id, scope.worktreeId, scope.projectRoot])
      const existing = connections.get(key)
      try {
        if (request.action === 'disconnect') {
          return existing ? await existing.disconnect() : { kind: 'closed' }
        }
        if (request.action === 'stop') {
          return existing?.stop() ?? { kind: 'closed' }
        }
        if (request.action === 'connect') {
          if (existing) {
            throw new Error('Disconnect first.')
          }
          watch(sender)
          const connection = new Connection(sender.id, scope, () => connections.delete(key))
          connections.set(key, connection)
          try {
            const root = await canonicalizeExistingDirectory(scope.projectRoot)
            if (!root || !(await isTrustedLocalWorkspace(store, scope.worktreeId, root))) {
              throw new Error('Choose a registered local workspace.')
            }
            if (connections.get(key) !== connection) {
              return { kind: 'closed' }
            }
            return await connection.connect(root, request)
          } catch (error) {
            connection.close()
            throw error
          }
        }
        if (!existing) {
          throw new Error('Reconnect to the database.')
        }
        if (
          request.action !== 'schema' &&
          request.action !== 'execute' &&
          request.action !== 'preview' &&
          request.action !== 'stage' &&
          request.action !== 'commit' &&
          request.action !== 'rollback'
        ) {
          throw new Error('Unknown database action.')
        }
        return await existing.query(request)
      } catch (error) {
        return {
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
          disconnected: !connections.has(key)
        }
      }
    }
  )
}

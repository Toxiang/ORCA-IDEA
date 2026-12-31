import { pathToFileURL } from 'node:url'
import type { JavaIndexSettings } from './jdtls-maven'
import type { JdkInstallation } from './jdtls-environment'

export function buildJdtlsSettings(
  jdk: JdkInstallation,
  projectJdk: JdkInstallation | null,
  options?: JavaIndexSettings
): Record<string, unknown> {
  const runtimes: { name: string; path: string; default?: boolean }[] = []
  if (projectJdk) {
    runtimes.push({
      name: `JavaSE-${projectJdk.major <= 8 ? '1.' : ''}${projectJdk.major}`,
      path: projectJdk.home,
      default: true
    })
  }
  if (projectJdk?.major !== jdk.major) {
    runtimes.push({ name: `JavaSE-${jdk.major}`, path: jdk.home })
  }
  return {
    java: {
      import: {
        maven: { enabled: true, offline: { enabled: options?.offline ?? true } },
        gradle: { enabled: true, offline: { enabled: true } }
      },
      configuration: {
        updateBuildConfiguration: 'automatic',
        maven: {
          userSettings: options?.settingsFile || null,
          globalSettings: options?.globalSettings || null
        },
        runtimes
      },
      autobuild: { enabled: true },
      completion: { enabled: true, guessMethodArguments: true },

      search: { scope: 'all' }
    }
  }
}

export function buildInitializeParams(
  projectRoot: string,
  settings: Record<string, unknown>,
  triggerFiles: string[] = []
): Record<string, unknown> {
  const rootUri = pathToFileURL(projectRoot).toString()
  return {
    processId: process.pid,
    clientInfo: { name: 'orca-java-navigation', version: '1.0.0' },
    rootPath: projectRoot,
    rootUri,
    workspaceFolders: [{ uri: rootUri, name: projectRoot.split(/[\\/]/).at(-1) ?? projectRoot }],
    capabilities: {
      workspace: {
        workspaceEdit: { documentChanges: true },
        configuration: true,
        workspaceFolders: true,
        didChangeConfiguration: { dynamicRegistration: true }
      },
      textDocument: {
        synchronization: { dynamicRegistration: true, didSave: true },
        definition: { linkSupport: true },
        documentSymbol: { hierarchicalDocumentSymbolSupport: true },
        typeDefinition: { linkSupport: true },
        implementation: { linkSupport: true },
        completion: { completionItem: { snippetSupport: true } },
        publishDiagnostics: { versionSupport: true },
        rename: { prepareSupport: true },
        formatting: { dynamicRegistration: true },
        codeAction: {
          codeActionLiteralSupport: {
            codeActionKind: { valueSet: ['quickfix', 'source.organizeImports'] }
          }
        },
        references: {}
      }
    },
    initializationOptions: {
      workspaceFolders: [rootUri],
      triggerFiles,
      settings,
      extendedClientCapabilities: { classFileContentsSupport: true }
    }
  }
}

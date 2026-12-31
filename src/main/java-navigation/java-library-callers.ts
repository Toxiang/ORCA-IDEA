import { pathToFileURL } from 'node:url'
import type {
  JavaCallHierarchyCall,
  JavaNavigationLocation
} from '../../shared/java-navigation/java-navigation-contract'
import { enclosingCallable } from './java-call-hierarchy-lambda'
import type { JavaCallHierarchyRegistry } from './java-call-hierarchy-registry'
import {
  normalizeJavaNavigationLocations,
  parseJavaNavigationRange
} from './java-navigation-locations'
import type { JavaNavigationQuerySession } from './java-navigation-query'
import { JdtlsRequestCancelledError, type JdtlsProcess } from './jdtls-lsp-client'

// JDT incomingCalls searches every dependency for common library methods.
export async function projectLibraryCallers(
  session: JavaNavigationQuerySession,
  client: JdtlsProcess,
  registry: JavaCallHierarchyRegistry,
  projectRoot: string,
  target: unknown,
  options: { requestId: string; timeoutMs: number }
): Promise<JavaCallHierarchyCall[]> {
  if (
    !target ||
    typeof target !== 'object' ||
    !('uri' in target) ||
    !('selectionRange' in target)
  ) {
    return []
  }
  const range = parseJavaNavigationRange(target.selectionRange)
  if (!range) {
    return []
  }
  const checkCurrent = () => {
    if (session.activeClient() !== client || session.consumeCancelled(options.requestId)) {
      throw new JdtlsRequestCancelledError()
    }
  }
  const raw = await client.request(
    'textDocument/references',
    {
      textDocument: { uri: target.uri },
      position: range.start,
      context: { includeDeclaration: false }
    },
    options
  )
  checkCurrent()
  const { locations } = await normalizeJavaNavigationLocations(projectRoot, raw)
  const grouped = new Map<string, JavaNavigationLocation[]>()
  for (const location of locations) {
    const sites = grouped.get(location.filePath) ?? []
    sites.push(location)
    grouped.set(location.filePath, sites)
  }
  const calls = new Map<string, JavaCallHierarchyCall>()
  for (const [file, sites] of grouped) {
    checkCurrent()
    const uri = pathToFileURL(file).toString()
    const symbols = await client.request(
      'textDocument/documentSymbol',
      { textDocument: { uri } },
      options
    )
    checkCurrent()
    for (const site of sites) {
      const owner = enclosingCallable(symbols, site.range)
      if (!owner) {
        continue
      }
      const registered = await registry.register({ ...owner, uri })
      if (!registered || !('item' in registered)) {
        continue
      }
      const { item } = registered
      const call: JavaCallHierarchyCall = calls.get(item.id) ?? { item, callSites: [] }
      call.callSites.push(site)
      calls.set(item.id, call)
    }
  }
  return [...calls.values()]
}

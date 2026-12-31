import { pathToFileURL } from 'node:url'
import type {
  JavaCallHierarchyItem,
  JavaNavigationPosition,
  JavaNavigationRange
} from '../../shared/java-navigation/java-navigation-contract'
import type { JavaCallHierarchyRegistry } from './java-call-hierarchy-registry'
import { parseJavaNavigationRange } from './java-navigation-locations'
import type { JavaNavigationQuerySession } from './java-navigation-query'
import { JdtlsRequestCancelledError, type JdtlsProcess } from './jdtls-lsp-client'

const METHOD = 6
const CONSTRUCTOR = 9

function compare(a: JavaNavigationPosition, b: JavaNavigationPosition): number {
  return a.line - b.line || a.character - b.character
}

function containsRange(outer: JavaNavigationRange, inner: JavaNavigationRange): boolean {
  return compare(outer.start, inner.start) <= 0 && compare(inner.end, outer.end) <= 0
}

export function lambdaOutgoingCalls(raw: unknown, lambda: JavaNavigationRange): unknown[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.flatMap((call) => {
    if (!Array.isArray(call?.fromRanges)) {
      return []
    }
    const fromRanges = call.fromRanges.filter((value: unknown) => {
      const range = parseJavaNavigationRange(value)
      return range && containsRange(lambda, range)
    })
    return fromRanges.length ? [{ ...call, fromRanges }] : []
  })
}

function hasLambdaHeader(text: string, range: JavaNavigationRange): boolean {
  const { start, end } = range
  const lines = text.split(/\r\n?|\n/)
  if (end.line >= lines.length || start.line > end.line) {
    return false
  }
  const region = lines.slice(start.line, end.line)
  region.push(lines[end.line].slice(0, end.character))
  const source = region.join('\n').slice(start.character)
  return /^(?:[\p{ID_Start}_$][\p{ID_Continue}$]*|\([^{};]*?\))\s*->/u.test(source)
}

export function enclosingCallable(
  symbols: unknown,
  lambda: JavaNavigationRange
): Pick<JavaCallHierarchyItem, 'name' | 'kind' | 'range' | 'selectionRange'> | null {
  if (!Array.isArray(symbols)) {
    return null
  }
  for (const symbol of symbols) {
    const range = parseJavaNavigationRange(symbol?.range)
    if (!range || !containsRange(range, lambda)) {
      continue
    }
    const nested = enclosingCallable(symbol.children, lambda)
    if (nested) {
      return nested
    }
    if (symbol.kind === METHOD || symbol.kind === CONSTRUCTOR) {
      const selectionRange = parseJavaNavigationRange(symbol.selectionRange)
      return selectionRange && typeof symbol.name === 'string'
        ? { name: symbol.name, kind: symbol.kind, range, selectionRange }
        : null
    }
    return null
  }
  return null
}

// JDT reports a synthetic method at the lambda parameter, which it cannot expand.
export async function resolveLambdaOwner(
  session: JavaNavigationQuerySession,
  client: JdtlsProcess,
  registry: JavaCallHierarchyRegistry,
  item: JavaCallHierarchyItem,
  options: { requestId: string; timeoutMs: number }
): Promise<JavaCallHierarchyItem | null> {
  if (item.kind !== METHOD) {
    return null
  }
  const uri = pathToFileURL(item.filePath).toString()
  const document = session.documentsMap().get(uri)
  if (!document || !hasLambdaHeader(document.text, item.range)) {
    return null
  }
  const checkCurrent = (): void => {
    if (
      session.consumeCancelled(options.requestId) ||
      session.activeClient() !== client ||
      session.documentsMap().get(uri) !== document
    ) {
      throw new JdtlsRequestCancelledError()
    }
  }
  const textDocument = { uri }
  const symbols = await client.request('textDocument/documentSymbol', { textDocument }, options)
  checkCurrent()
  const selection = enclosingCallable(symbols, item.range)?.selectionRange
  if (!selection || compare(selection.end, item.range.start) > 0) {
    return null
  }
  const raw = await client.request(
    'textDocument/prepareCallHierarchy',
    { textDocument, position: selection.start },
    options
  )
  const { roots } = await registry.normalizePrepare(raw)
  checkCurrent()
  return (
    roots.find(
      (root) =>
        root.filePath === item.filePath &&
        (root.kind === METHOD || root.kind === CONSTRUCTOR) &&
        compare(root.selectionRange.start, selection.start) === 0 &&
        containsRange(root.range, item.range)
    ) ?? null
  )
}

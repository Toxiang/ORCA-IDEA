import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { libraryFile } from './java-library-source'
import { fileURLToPath } from 'node:url'
import type {
  JavaCallHierarchyCall,
  JavaCallHierarchyDirection,
  JavaCallHierarchyItem,
  JavaNavigationLocation,
  JavaNavigationPosition
} from '../../shared/java-navigation/java-navigation-contract'
import { buildJavaNavigationLocation, parseJavaNavigationRange } from './java-navigation-locations'
import {
  canonicalizeExistingFile,
  isStrictlyInsideCanonicalRoot
} from './java-navigation-workspace'

const MAX_CACHED_ITEMS = 4096
const MAX_NAME_LENGTH = 1024
const MAX_DETAIL_LENGTH = 2048

type CachedCallHierarchyItem = {
  identityKey: string
  raw: unknown
  item: JavaCallHierarchyItem
  invocation?: {
    uri: string
    version: number
    position: JavaNavigationPosition
  }
}

type NormalizedItemFields = Omit<JavaCallHierarchyItem, 'id'>

type NormalizedCallResult = { external: true } | { call: JavaCallHierarchyCall } | null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function optionalDetail(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return undefined
  }
  return value.length > MAX_DETAIL_LENGTH ? value.slice(0, MAX_DETAIL_LENGTH) : value
}

function positionKey(range: { start: { line: number; character: number } }): string {
  return `${range.start.line}:${range.start.character}`
}

export class JavaCallHierarchyRegistry {
  private readonly projectRoot: string
  private readonly items = new Map<string, CachedCallHierarchyItem>()
  private readonly identities = new Map<string, string>()

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot
  }

  clear(): void {
    this.items.clear()
    this.identities.clear()
  }

  private async normalizeFields(raw: unknown): Promise<NormalizedItemFields | 'external' | null> {
    if (!isRecord(raw)) {
      return null
    }
    const { name, kind } = raw
    if (typeof name !== 'string' || !name || name.length > MAX_NAME_LENGTH) {
      return null
    }
    if (
      typeof kind !== 'number' ||
      !Number.isInteger(kind) ||
      kind < 0 ||
      typeof raw.uri !== 'string'
    ) {
      return null
    }
    const range = parseJavaNavigationRange(raw.range)
    const selectionRange = parseJavaNavigationRange(raw.selectionRange)
    if (!range || !selectionRange) {
      return null
    }
    const common = {
      name,
      kind,
      detail: optionalDetail(raw.detail),
      range,
      selectionRange
    }
    const library = libraryFile(raw.uri)
    if (library) {
      return {
        library: true,
        ...common,
        filePath: '',
        relativePath: library.name
      }
    }
    let rawFilePath: string
    try {
      rawFilePath = path.resolve(fileURLToPath(raw.uri))
    } catch {
      return 'external'
    }
    const canonicalFile = await canonicalizeExistingFile(rawFilePath)
    if (!canonicalFile || !isStrictlyInsideCanonicalRoot(this.projectRoot, canonicalFile)) {
      return 'external'
    }
    return {
      ...common,
      filePath: canonicalFile,
      relativePath: path.relative(this.projectRoot, canonicalFile).split(path.sep).join('/')
    }
  }

  async register(
    raw: unknown
  ): Promise<{ item: JavaCallHierarchyItem } | { external: true } | null> {
    const fields = await this.normalizeFields(raw)
    if (fields === 'external') {
      return { external: true }
    }
    if (!fields) {
      return null
    }
    const identityKey = [
      fields.library && isRecord(raw) ? raw.uri : fields.filePath,
      fields.name,
      fields.kind,
      positionKey(fields.range),
      positionKey(fields.selectionRange)
    ].join('|')
    const existingId = this.identities.get(identityKey)
    const existing = existingId ? this.items.get(existingId) : undefined
    if (existing) {
      existing.raw = raw
      return { item: existing.item }
    }
    const id = randomUUID()
    const item: JavaCallHierarchyItem = { id, ...fields }
    this.items.set(id, { identityKey, raw, item })
    this.identities.set(identityKey, id)
    if (this.items.size > MAX_CACHED_ITEMS) {
      const oldest = this.items.entries().next().value
      if (oldest) {
        this.items.delete(oldest[0])
        this.identities.delete(oldest[1].identityKey)
      }
    }
    return { item }
  }

  getItem(itemId: string): CachedCallHierarchyItem | null {
    return this.items.get(itemId) ?? null
  }

  rememberInvocation(
    item: JavaCallHierarchyItem,
    uri: string,
    version: number,
    position: JavaNavigationPosition,
    source: string | undefined
  ): void {
    const cached = this.items.get(item.id)
    if (
      !cached ||
      item.kind !== 6 ||
      (!item.library && positionKey(item.range) !== positionKey(item.selectionRange))
    ) {
      return
    }
    const name = item.name.split('(')[0]
    const { character } = position
    if (!name || !source) {
      return
    }
    const start = source.lastIndexOf(name, character)
    if (
      start !== -1 &&
      character <= start + name.length &&
      /^\s*\(/.test(source.slice(start + name.length))
    ) {
      cached.invocation = { uri, version, position: { line: position.line, character: start } }
    }
  }

  resolveOutgoingInvocations(
    calls: JavaCallHierarchyCall[],
    uri: string,
    document: { text: string; version: number }
  ): void {
    let lines: string[] | undefined
    for (const { item, callSites } of calls) {
      if (
        item.kind !== 6 ||
        (!item.library && positionKey(item.range) !== positionKey(item.selectionRange))
      ) {
        continue
      }
      const name = item.name.split('(')[0]
      if (!name) {
        continue
      }
      lines ??= document.text.split(/\r\n?|\n/)
      for (const site of callSites) {
        // JDT can include the entire receiver chain in a generated method's outgoing range.
        const { start, end } = site.range
        const source = lines[end.line]
        const index = source?.lastIndexOf(name, end.character - name.length)
        if (
          index === undefined ||
          index === -1 ||
          (start.line === end.line && index < start.character) ||
          (index > 0 && /[\p{ID_Continue}$]/u.test(source[index - 1])) ||
          !/^\s*\([^()]*\)$/.test(source.slice(index + name.length, end.character))
        ) {
          continue
        }
        const position = { line: end.line, character: index }
        site.range = { start: position, end }
        this.rememberInvocation(item, uri, document.version, position, source)
      }
    }
  }

  incomingTarget(
    entry: CachedCallHierarchyItem,
    documents: Map<string, { version: number }>
  ): unknown {
    const { raw, invocation } = entry
    if (
      !invocation ||
      !isRecord(raw) ||
      documents.get(invocation.uri)?.version !== invocation.version
    ) {
      return raw
    }
    // JDT places generated methods on a field or annotation. Only the invocation resolves the method.
    const range = { start: invocation.position, end: invocation.position }
    return { ...raw, uri: invocation.uri, range, selectionRange: range }
  }

  async normalizePrepare(raw: unknown): Promise<{
    roots: JavaCallHierarchyItem[]
    externalTargetsSkipped?: number
  }> {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : []
    const roots: JavaCallHierarchyItem[] = []
    const seen = new Set<string>()
    let externalTargetsSkipped = 0
    for (const value of list) {
      const registered = await this.register(value)
      if (!registered) {
        continue
      }
      if ('external' in registered) {
        externalTargetsSkipped += 1
        continue
      }
      if (!seen.has(registered.item.id)) {
        seen.add(registered.item.id)
        roots.push(registered.item)
      }
    }
    return externalTargetsSkipped > 0 ? { roots, externalTargetsSkipped } : { roots }
  }

  async normalizeCall(
    rawCall: unknown,
    direction: JavaCallHierarchyDirection,
    sourceFilePath?: string
  ): Promise<NormalizedCallResult> {
    if (!isRecord(rawCall)) {
      return null
    }
    const targetRaw = direction === 'incoming' ? rawCall.from : rawCall.to
    if (direction === 'incoming' && isRecord(targetRaw) && libraryFile(targetRaw.uri)) {
      return { external: true }
    }
    const registered = await this.register(targetRaw)
    if (!registered) {
      return null
    }
    if ('external' in registered) {
      return { external: true }
    }
    const siteFile = direction === 'incoming' ? registered.item.filePath : sourceFilePath
    if (!siteFile) {
      return { call: { item: registered.item, callSites: [] } }
    }
    const callSites: JavaNavigationLocation[] = []
    const seen = new Set<string>()
    const ranges = Array.isArray(rawCall.fromRanges) ? rawCall.fromRanges : []
    for (const rawRange of ranges) {
      const range = parseJavaNavigationRange(rawRange)
      if (!range) {
        continue
      }
      const location = await buildJavaNavigationLocation(this.projectRoot, siteFile, range)
      if (!location) {
        continue
      }
      const key = `${location.filePath}:${positionKey(range)}:${range.end.line}:${range.end.character}`
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      callSites.push(location)
    }
    return { call: { item: registered.item, callSites } }
  }
}

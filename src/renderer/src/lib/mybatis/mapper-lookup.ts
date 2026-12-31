import type { ResolvedEditorNavContext } from '@/lib/editor/navigation/monaco-navigation-providers'
import { joinWorktreePath } from '../editor/navigation/import-candidate-paths'
import { javaMapper, xmlMapper, type Mapper } from './mapper'

// Dev builds may not have the bundled search binary. Keep the fallback bounded.
async function listCandidates(
  ctx: ResolvedEditorNavContext,
  simple: string,
  xml: boolean,
  signal: AbortSignal
) {
  const { listDir } = ctx.host
  const files: { filePath: string; relativePath: string }[] = []
  if (!listDir) {
    return files
  }
  const module = ctx.relativePath.replaceAll('\\', '/').match(/^(.*?src\/(?:main|test))\//)?.[1]
  const queue = module ? [`${module}/${xml ? 'java' : 'resources'}`, ''] : ['']
  const visited = new Set<string>()
  for (let i = 0; i < queue.length && visited.size < 80 && !signal.aborted; i++) {
    const dir = queue[i]
    if (visited.has(dir)) {
      continue
    }
    visited.add(dir)
    const entries = await listDir(
      dir ? joinWorktreePath(ctx.worktreePath, dir) : ctx.worktreePath
    ).catch(() => [])
    for (const entry of entries) {
      if (entry.name.startsWith('.') || /^(target|build|out|dist|node_modules)$/.test(entry.name)) {
        continue
      }
      const relativePath = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory) {
        if (queue.length < 400) {
          queue.push(relativePath)
        }
      } else if (
        entry.name === `${simple}.${xml ? 'java' : 'xml'}` ||
        (!xml && entry.name.endsWith('.xml') && files.length < 16)
      ) {
        const file = { relativePath, filePath: joinWorktreePath(ctx.worktreePath, relativePath) }
        if (entry.name === `${simple}.${xml ? 'java' : 'xml'}`) {
          files.unshift(file)
        } else {
          files.push(file)
        }
      }
    }
  }
  return files
}

export async function lookup(
  ctx: ResolvedEditorNavContext,
  mapper: Mapper,
  xml: boolean,
  method: string | undefined,
  signal: AbortSignal,
  maxLength: number
) {
  const simple = mapper.namespace.split('.').at(-1)
  if (!simple) {
    return
  }
  if (xml && /^[\p{L}\p{N}_$]+(?:\.[\p{L}\p{N}_$]+)*$/u.test(mapper.namespace)) {
    const root = ctx.relativePath.replaceAll('\\', '/').match(/^(.*?src\/(?:main|test))\//)?.[1]
    if (root) {
      const relativePath = `${root}/java/${mapper.namespace.replaceAll('.', '/')}.java`
      const filePath = joinWorktreePath(ctx.worktreePath, relativePath)
      const target = await resolve({ relativePath, filePath })
      if (target) {
        return target
      }
    }
  }
  const search = await ctx.host
    .searchFiles(
      {
        rootPath: ctx.worktreePath,
        query: xml ? simple : mapper.namespace,
        caseSensitive: true,
        includePattern: xml ? '*.java' : '*.xml',
        excludePattern: '**/target/**,**/build/**',
        maxResults: 250,
        searchLane: 'navigation'
      },
      signal
    )
    .catch(() => null)
  const files = search?.files.length ? search.files : await listCandidates(ctx, simple, xml, signal)
  const candidates = files.filter(
    (file) => !xml || file.relativePath.split(/[\\/]/).at(-1) === `${simple}.java`
  )
  for (const file of candidates.slice(0, 16)) {
    if (signal.aborted) {
      return
    }
    const result = await resolve(file)
    if (result) {
      return result
    }
  }
  return undefined
  async function resolve(file: { relativePath: string; filePath: string }) {
    const data = await ctx.host.readFile(file.filePath).catch(() => null)
    if (!data || data.isBinary || data.content.length > maxLength) {
      return
    }
    const target = xml ? javaMapper(data.content) : xmlMapper(data.content)
    if (target?.namespace !== mapper.namespace) {
      return
    }
    const offset = method
      ? target.methods.find((entry) => entry.name === method)?.offset
      : target.offset
    if (offset === undefined) {
      return
    }
    const before = data.content.slice(0, offset)
    return {
      filePath: file.filePath,
      relativePath: file.relativePath,
      worktreeId: ctx.worktreeId,
      runtimeEnvironmentId: ctx.runtimeEnvironmentId,
      line: before.split('\n').length,
      column: offset - before.lastIndexOf('\n'),
      matchLength: method?.length ?? (xml ? simple?.length : mapper.namespace.length) ?? 0
    }
  }
}

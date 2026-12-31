import { createHash } from 'node:crypto'
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type { JavaLaunch } from '../../shared/java-navigation/java-run'
import type { DebugRequests } from './java-debug-protocol'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'

type ClassIndex = Map<string, string>
export class JavaHotSwap {
  private baseline?: ClassIndex
  private error?: string
  constructor(
    private root: string,
    private request: JavaLaunch
  ) {}
  async initialize(): Promise<void> {
    try {
      this.baseline = await this.scan()
    } catch (e) {
      this.error = String(e)
    }
  }
  async apply(rpc: DebugRequests): Promise<string> {
    if (!this.baseline) {
      throw new Error(this.error ?? '缺少调试启动时的类信息，请重新启动')
    }
    const updates: string[] = []
    const next = await this.scan(updates)
    for (const file of this.baseline.keys()) {
      if (!next.has(file)) {
        throw new Error('检测到已删除的类，请重新启动调试')
      }
    }
    if (!updates.length) {
      return '没有需要热部署的类'
    }
    const [count] = await rpc.send(`reload ${updates.join(' ')}`)
    this.baseline = next
    return `已热部署 ${Number(count)} 个类。正在执行的方法将在下次调用时生效`
  }
  private async scan(updates?: string[]): Promise<ClassIndex> {
    const index: ClassIndex = new Map()
    const modules = new Set([this.request.launch.pom, ...this.request.modulePoms])
    const changed = new Set<string>()
    let total = 0
    let entries = 0
    for (const pom of modules) {
      const dest = path.resolve(this.root, path.dirname(pom), 'target', 'classes')
      if (!isStrictlyInsideCanonicalRoot(this.root, dest)) {
        continue
      }
      const dir = await realpath(dest).catch((e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') {
          return null
        }
        throw e
      })
      if (!dir || !isStrictlyInsideCanonicalRoot(this.root, dir)) {
        continue
      }
      const queue = [dir]
      for (const parent of queue) {
        for (const file of await readdir(parent, { withFileTypes: true })) {
          if (++entries > 50000) {
            throw new Error('类目录太大，热部署最多扫描 50000 项')
          }
          const location = path.join(parent, file.name)
          if (file.isDirectory()) {
            queue.push(location)
            continue
          }
          if (
            !file.isFile() ||
            !file.name.endsWith('.class') ||
            file.name === 'module-info.class' ||
            index.has(location)
          ) {
            continue
          }
          if ((await stat(location)).size > 4 * 1024 * 1024) {
            throw new Error('单个类超过 4 MB，请重启应用')
          }
          const bytes = await readFile(location)
          const hash = createHash('sha256').update(bytes).digest('hex')
          index.set(location, hash)
          if (!updates || this.baseline?.get(location) === hash) {
            continue
          }
          const name = path.relative(dir, location).slice(0, -6).split(path.sep).join('.')
          if (!this.baseline?.has(location)) {
            throw new Error(`新增类需要重启调试 · ${name}`)
          }
          if (changed.has(name)) {
            throw new Error(`多个模块含同名类，请重启调试 · ${name}`)
          }
          changed.add(name)
          total += bytes.length
          if (total > 16 * 1024 * 1024 || updates.length >= 512) {
            throw new Error('变更过多，请重启调试')
          }
          updates.push(`${Buffer.from(name).toString('base64')}:${bytes.toString('base64')}`)
        }
      }
    }
    return index
  }
}

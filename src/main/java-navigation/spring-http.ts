import type { SpringRequest, SpringResult } from '../../shared/java-navigation/java-tools'
import { scanSpring } from './spring-index'

function requestHeaders(input: Record<string, string> = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length > 64
  ) {
    throw new Error('请求头无效')
  }
  for (const [name, value] of Object.entries(input)) {
    if (
      !/^[\w!#$%&'*+.^`|~-]{1,128}$/.test(name) ||
      /^(?:host|connection|content-length|transfer-encoding|upgrade|expect|te|trailer|keep-alive|proxy-.*)$/i.test(
        name
      ) ||
      typeof value !== 'string' ||
      value.length > 8192 ||
      /[\r\n\0]/.test(value)
    ) {
      throw new Error('请求头名称或值不受支持')
    }
    headers.set(name, value)
  }
  return headers
}

export class SpringHttp {
  private active = new Map<string, AbortController>()
  stop() {
    for (const c of this.active.values()) {
      c.abort()
    }
    this.active.clear()
  }
  async run(root: string, req: SpringRequest): Promise<SpringResult> {
    const key = JSON.stringify([root, req.worktreeId, req.id])
    if (req.action === 'cancel') {
      this.active.get(key)?.abort()
      return {}
    }
    if (req.action === 'scan' || req.action === 'navigate') {
      return scanSpring(root, req)
    }
    const { method, port, body } = req
    if (
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      !['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(method) ||
      !/^\/(?!\/)/.test(req.path) ||
      /[\\\r\n{}]/.test(req.path) ||
      req.path.length > 8192 ||
      body.length > 1024 * 1024
    ) {
      throw new Error('请检查端口、路径参数和请求体')
    }
    const base = `http://127.0.0.1:${port}`
    const url = new URL(req.path, base)
    if (
      url.origin !== new URL(base).origin ||
      url.username ||
      url.password ||
      this.active.has(key)
    ) {
      throw new Error('仅允许本机请求')
    }
    const controller = new AbortController()
    this.active.set(key, controller)
    const timer = setTimeout(() => controller.abort(), 90000)
    try {
      const res = await fetch(url, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: requestHeaders(req.headers),
        body: method === 'GET' || !body ? undefined : body
      })
      const data: Buffer[] = []
      let size = 0
      const reader = res.body?.getReader()
      while (reader) {
        const chunk = await reader.read()
        if (chunk.done) {
          break
        }
        size += chunk.value.length
        if (size > 1024 * 1024) {
          await reader.cancel()
          throw new Error('响应超过 1 MB')
        }
        data.push(Buffer.from(chunk.value))
      }
      return {
        output: `${res.status} ${res.statusText}\n${Buffer.concat(data).toString('utf8')}`
      }
    } finally {
      clearTimeout(timer)
      this.active.delete(key)
    }
  }
}

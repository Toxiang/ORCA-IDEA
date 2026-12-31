export type HttpDraft = {
  method: string
  port: string
  path: string
  headers: string
  body: string
}
export const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
export const emptyDraft: HttpDraft = {
  method: 'GET',
  port: '8080',
  path: '/',
  headers: '',
  body: ''
}
const variable = /\{\{([a-zA-Z_][\w.-]{0,63})\}\}/g
const sensitive =
  /(?:auth|cookie|pass(?:word|wd)?|secret|token|credential|session|api[-_]?key|private[-_]?key|signature|csrf|xsrf|(?:^|[-_])key$)/i
const placeholder = /^(?:(?:Bearer|Basic|Token)\s+)?\{\{[a-zA-Z_][\w.-]{0,63}\}\}$/i
const credential = /\b(?:Bearer|Basic)\s+(?!\{\{)[\w.+/=-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+/i

export function variables(draft: HttpDraft) {
  return [
    ...new Set(
      [draft.headers, draft.path, draft.body].flatMap((text) =>
        Array.from(text.matchAll(variable), (m) => m[1])
      )
    )
  ]
}

function safeJson(value: unknown): boolean {
  if (!value || typeof value !== 'object') {
    return true
  }
  return Object.entries(value).every(([key, item]) =>
    sensitive.test(key) ? typeof item === 'string' && placeholder.test(item) : safeJson(item)
  )
}

export function headersFor(text: string) {
  const headers: Record<string, string> = {}
  const names = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      continue
    }
    const parts = /^([A-Za-z][A-Za-z0-9_-]*):[ \t]*(.*)$/.exec(line)
    if (
      !parts ||
      names.has(parts[1].toLowerCase()) ||
      parts[1].length > 128 ||
      parts[2].length > 8192 ||
      parts[2].includes('\0') ||
      /^(host|content-length|transfer-encoding|connection|upgrade|proxy-.*|expect|trailer|te|keep-alive|constructor|prototype)$/i.test(
        parts[1]
      )
    ) {
      return
    }
    names.add(parts[1].toLowerCase())
    headers[parts[1]] = parts[2].trim()
  }
  return headers
}

export function draftIssue(draft: HttpDraft): 'request' | 'credentials' | 'headers' | undefined {
  const { path, port, headers, method, body } = draft
  if (
    !methods.includes(method) ||
    !/^\d{1,5}$/.test(port) ||
    +port < 1 ||
    +port > 65535 ||
    !/^\/(?!\/)/.test(path) ||
    /[\\\s#{}]/.test(path.replace(variable, '')) ||
    path.length > 8192 ||
    body.length > 1024 * 1024 ||
    headers.length > 16384 ||
    /^###/m.test(body) ||
    /[\r\n]/.test(path) ||
    variables(draft).length > 24 ||
    [headers, body].some((text) => text.replace(variable, '').includes('{{'))
  ) {
    return 'request'
  }
  const pairs = headersFor(headers)
  if (
    !pairs ||
    /[\r\n]/.test(headers.replaceAll('\r\n', '').replaceAll('\n', '')) ||
    Object.keys(pairs).length > 64
  ) {
    return 'headers'
  }
  if (
    Object.entries(pairs).some(
      ([name, value]) => sensitive.test(name) && !placeholder.test(value)
    ) ||
    [headers, body, path].some((value) => credential.test(value))
  ) {
    return 'credentials'
  }
  const params = new URLSearchParams(path.split('?').slice(1).join('?'))
  for (const [key, value] of params) {
    if (sensitive.test(key) && !placeholder.test(value)) {
      return 'credentials'
    }
  }
  if (body.trim()) {
    try {
      if (!safeJson(JSON.parse(body))) {
        return 'credentials'
      }
    } catch {
      if (!placeholder.test(body.trim())) {
        return 'request'
      }
    }
  }
  return undefined
}

export function formatRequest(draft: HttpDraft) {
  const { method, path, port, headers, body } = draft
  return [
    `${method} http://127.0.0.1:${port}${path}`,
    ...headers.split(/\r?\n/).filter((h) => h.trim()),
    '',
    method === 'GET' ? '' : body
  ].join('\n')
}

export function parseRequests(content: string): HttpDraft[] {
  const result: HttpDraft[] = []
  for (const section of content
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .split(/^###[^\n]*$/m)) {
    const text = section.trim().replace(/^(?:(?:#|\/\/)[^\n]*\n\s*)+/, '')
    if (!text) {
      continue
    }
    const [head, ...rest] = text.split('\n\n')
    const [start, ...headers] = head.split('\n')
    const line =
      /^([A-Z]+)\s+http:\/\/(?:127\.0\.0\.1|localhost):(\d+)(\/\S*)(?: HTTP\/1\.[01])?$/.exec(start)
    if (!line || result.length >= 50) {
      return []
    }
    const draft = {
      method: line[1],
      port: line[2],
      path: line[3],
      headers: headers.join('\n'),
      body: rest.join('\n\n')
    }
    if (draftIssue(draft) || (draft.method === 'GET' && draft.body)) {
      return []
    }
    result.push(draft)
  }
  return result
}

export function materialize(draft: HttpDraft, values: Map<string, string>) {
  const headers = headersFor(draft.headers) ?? {}
  const replace = (text: string) =>
    text.replace(variable, (_, name: string) => values.get(name) ?? '')
  return {
    method: draft.method,
    port: Number(draft.port),
    path: draft.path.replace(variable, (_, name: string) =>
      encodeURIComponent(values.get(name) ?? '')
    ),
    headers: Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [name, replace(value)])
    ),
    body:
      draft.method === 'GET'
        ? ''
        : draft.body.replace(variable, (_, name: string) =>
            JSON.stringify(values.get(name) ?? '').slice(1, -1)
          )
  }
}

export function redactOutput(text: string, values: Map<string, string>) {
  for (const value of values.values()) {
    if (value) {
      for (const form of [value, encodeURIComponent(value), JSON.stringify(value).slice(1, -1)]) {
        text = text.replaceAll(form, '•••')
      }
    }
  }
  return text
}

export function validHttpFile(name: string) {
  return (
    /^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,99}\.http$/iu.test(name) &&
    !/^(?:con|aux|nul|prn|com\d|lpt\d)\./i.test(name)
  )
}

import type { Mapper, Mapping } from './mapper'

const literals =
  /\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"""(?:\\[\s\S]|(?!""")[^\\])*"""|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'/g
const blank = (text: string) => text.replace(/[^\r\n]/g, ' ')

export function javaSql(source: string): Mapper | undefined {
  if (!source.includes('@')) {
    return
  }
  const masked = source.replace(literals, blank)
  const methods: Mapping[] = []
  for (const match of masked.matchAll(
    /@(?:[\w$]+\.)*(Select|Insert|Update|Delete|Query|NativeQuery)\s*\(/g
  )) {
    const start = match.index + match[0].length
    const end = masked.indexOf(')', start)
    if (end < start) {
      continue
    }
    const args = masked.slice(start, end)
    if (match[1] === 'Query' && !/\bnativeQuery\s*=\s*true\b/.test(args)) {
      continue
    }
    const value = /\bvalue\s*=/.exec(args)
    const offset = value ? value.index + value[0].length : 0
    const stop = args.slice(offset).search(/,\s*\w+\s*=/)
    const last = stop < 0 ? end : start + offset + stop
    const first = start + offset
    if (!/^[\s,+{}]*$/.test(masked.slice(first, last))) {
      continue
    }
    const parts = [...source.slice(first, last).matchAll(literals)].filter((item) =>
      item[0].startsWith('"')
    )
    if (!parts.length) {
      continue
    }
    const chunks: string[] = []
    let cursor = first
    for (const literal of parts) {
      const quote = literal[0].startsWith('"""') ? 3 : 1
      const body = first + literal.index + quote
      chunks.push(
        blank(source.slice(cursor, body)),
        literal[0]
          .slice(quote, -quote)
          .replace(/\\(["'\\])|\\./g, (_, char: string | undefined) => (char ? ` ${char}` : '  '))
      )
      cursor = first + literal.index + literal[0].length - quote
    }
    const sql = chunks.join('')
    methods.push({ name: match[1], start: first, offset: first, end: last, body: first, sql })
  }
  if (!methods.length) {
    return
  }
  return { namespace: '', offset: 0, methods }
}

export function selectedRead(mapper: Mapper, start: number, end: number): string | undefined {
  const entry = mapper.methods.find(
    (m) => m.body !== undefined && m.sql && start >= m.body && end <= m.body + m.sql.length
  )
  if (!entry?.sql || entry.body === undefined || end <= start) {
    return
  }
  const raw = entry.sql.slice(start - entry.body, end - entry.body).trim()
  const sql = raw.replace(/;$/, '').trim()
  const code = sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|\x60[^\x60]*\x60/g, blank)
  if (
    !/^select\b/i.test(code) ||
    /[;'"\x60\\]|--|\/\*|\b(?:update|insert|delete|merge|replace|alter|drop|create|truncate|call|copy|execute|into|lock|attach|pragma|grant|revoke|load_extension|nextval|setval)\b/i.test(
      code
    )
  ) {
    return
  }
  return sql
}

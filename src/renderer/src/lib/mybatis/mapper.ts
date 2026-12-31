export type Mapping = {
  name: string
  offset: number
  start: number
  end: number
  sql?: string
  body?: number
}

export type Mapper = {
  namespace: string
  offset: number
  methods: Mapping[]
}

const blank = (text: string) => text.replace(/[^\r\n]/g, ' ')

export function xmlMapper(source: string): Mapper | undefined {
  const text = source.replace(/<!--[\s\S]*?-->/g, blank)
  const header = /<mapper\b[^>]*?\bnamespace\s*=\s*["']([^"']+)["']/.exec(text)
  if (!header) {
    return
  }
  const methods: Mapping[] = []
  const block =
    /<(select|update|insert|delete|sql)\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/\1\s*>/g
  for (const match of text.matchAll(block)) {
    const id = /\bid\s*=\s*["']([^"']+)["']/.exec(match[2])
    if (!id) {
      continue
    }
    const body = match.index + match[1].length + match[2].length + 2
    const sql = match[3].replace(
      /<!\[CDATA\[([\s\S]*?)\]\]>|<\/?[a-zA-Z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g,
      (tag: string, content: string | undefined) =>
        content === undefined ? blank(tag) : `         ${content}   `
    )
    methods.push({
      name: id[1],
      start: match.index,
      end: match.index + match[0].length,
      offset: match.index + 1 + match[1].length + id.index + id[0].length - id[1].length - 1,
      sql,
      body
    })
  }
  return {
    namespace: header[1],
    offset: header.index + header[0].length - header[1].length - 1,
    methods
  }
}

export function javaMapper(source: string): Mapper | undefined {
  const text = source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
    blank
  )
  const header = /\binterface\s+([\p{L}_$][\p{L}\p{N}_$]*)/u.exec(text)
  if (!header) {
    return
  }
  const pkg = /\bpackage\s+([\w.$\p{L}]+)\s*;/u.exec(text)?.[1]
  const namespace = pkg ? `${pkg}.${header[1]}` : header[1]
  const methods: Mapping[] = []
  const declarations =
    /(?<![@\p{L}\p{N}_$.])([\p{L}_$][\p{L}\p{N}_$]*)\s*\((?:[^(){};]|\([^()]*\))*\)\s*(?:throws\s+[\w$.,\s]+)?;/gu
  for (const match of text.matchAll(declarations)) {
    if (match.index < header.index) {
      continue
    }
    methods.push({
      name: match[1],
      start: match.index,
      offset: match.index,
      end: match.index + match[0].length
    })
  }
  return { namespace, offset: header.index + header[0].length - header[1].length, methods }
}

export function sqlAt(mapper: Mapper, offset: number) {
  const method = mapper.methods.find(
    (item) =>
      item.body !== undefined &&
      offset >= item.body &&
      offset <= item.body + (item.sql?.length ?? 0)
  )
  if (!method?.sql || method.body === undefined) {
    return
  }
  return { text: method.sql, offset: offset - method.body }
}

export const keywords = new Set(
  'SELECT FROM WHERE AND OR NOT IN IS NULL LIKE BETWEEN AS ORDER GROUP BY HAVING LIMIT OFFSET JOIN LEFT RIGHT OUTER INNER CROSS ON UNION ALL DISTINCT ASC DESC INSERT INTO VALUES UPDATE SET DELETE WITH CASE WHEN THEN ELSE END EXISTS RETURNING COUNT MAX MIN AVG SUM COALESCE CAST TRUE FALSE'.split(
    ' '
  )
)
export function sqlTokens(text: string) {
  return text.matchAll(/--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|[#$]\{[^}]*\}|\b\w+\b/g)
}

export function tableAliases(sql: string) {
  const tables = new Map<string, string>()
  const text = sql
    .replace(/--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'/g, blank)
    .replace(/["\x60]/g, '')
  for (const match of text.matchAll(
    /\b(?:from|join|update|into)\s+(?:[\w$]+\.)?([\w$]+)(?=(?:\s+(?:as\s+)?([\w$]+))?)/gi
  )) {
    const table = match[1].toLowerCase()
    tables.set(table, table)
    if (match[2] && !keywords.has(match[2].toUpperCase())) {
      tables.set(match[2].toLowerCase(), table)
    }
  }
  return tables
}

import type { SpringTarget } from '../../shared/java-navigation/java-tools'

export type SymbolSite = SpringTarget & {
  kind: 'bean' | 'inject' | 'route' | 'client' | 'key' | 'property' | 'main'
  springBoot?: boolean
  names: string[]
  types: string[]
  module: string
  first: number
  last: number
  primary?: boolean
  service?: string
  path?: string
  method?: string
}
type Token = { text: string; line: number; column: number; name?: string; args?: string }
type Document = { filePath: string; relativePath: string; module: string }

function tokenize(text: string) {
  const tokens: Token[] = []
  let line = 1,
    start = 0
  const pattern =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[\p{L}\w$.]+|[\p{L}\w$]+|[^\s]/gu
  for (const m of text.matchAll(pattern)) {
    const word = m[0]
    const gap = text.slice(start, m.index)
    line += gap.split('\n').length - 1
    if (!word.startsWith('//') && !word.startsWith('/*')) {
      tokens.push({ text: word, line, column: m.index - text.lastIndexOf('\n', m.index - 1) })
    }
    line += word.split('\n').length - 1
    start = m.index + word.length
    if (tokens.length > 60000) {
      break
    }
  }
  const result: Token[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.text.startsWith('@')) {
      t.name = t.text.slice(1).split('.').pop()
      if (tokens[i + 1]?.text === '(') {
        const begin = i + 2
        let depth = 1
        i++
        while (i + 1 < tokens.length && depth) {
          i++
          if (tokens[i].text === '(') {
            depth++
          }
          if (tokens[i].text === ')') {
            depth--
          }
        }
        t.args = tokens
          .slice(begin, i)
          .map((k) => k.text)
          .join('')
      }
    }
    result.push(t)
  }
  return result
}
function attr(t: Token | undefined, keys = 'value|name', first = true) {
  const arg = t?.args ?? ''
  return (
    new RegExp(`(?:^|,)(?:${keys})=\\{?"([^"]+)"`).exec(arg)?.[1] ??
    (first ? /^\{?"([^"]+)"/.exec(arg)?.[1] : undefined)
  )
}
const annotation = (list: Token[], key: string) => list.find((t) => t.name === key)
const mapping = (t: Token) => /^(Get|Post|Put|Delete|Patch|Request)Mapping$/.test(t.name ?? '')
const condition = (list: Token[]) =>
  list.some((t) => t.name === 'Profile' || t.name?.startsWith('Conditional'))
const modifiers =
  /^(private|public|protected|final|static|abstract|synchronized|default|transient|volatile)$/
function segments(params: Token[]) {
  const result: Token[][] = [[]]
  let depth = 0
  for (const t of params) {
    if (t.text === '<') {
      depth++
    }
    if (t.text === '>') {
      depth--
    }
    if (!depth && t.text === ',') {
      result.push([])
    } else if (depth === 0) {
      result.at(-1)!.push(t)
    }
  }
  return result
}

export function javaSites(doc: Document, source: string) {
  const sites: SymbolSite[] = []
  if (!source.includes('@') && !source.includes('main')) {
    return sites
  }
  const tokens = tokenize(source)
  const item = (
    t: Token,
    kind: SymbolSite['kind'],
    label: string,
    first = t.line,
    last = t.line
  ): SymbolSite => ({
    ...doc,
    kind,
    label,
    line: t.line,
    column: t.column,
    first,
    last,
    names: [],
    types: []
  })
  for (const t of tokens) {
    if (t.name && t.args?.includes('${')) {
      for (const m of t.args.matchAll(/\$\{([\w.-]+)/g)) {
        sites.push({ ...item(t, 'key', m[1]), names: [m[1]] })
      }
    }
  }
  let packageName = '',
    owner = '',
    springBoot = false,
    prefix = '',
    client: Token | undefined,
    controller = false,
    conditional = false,
    managed = false
  let depth = 0,
    stmt: Token[] = []
  function bean(head: Token[], name: Token, types: string[], mark: Token, method = false) {
    const id =
      attr(mark) ??
      (method ? name.text : name.text.replace(/^([A-Z])(?=[^A-Z]|$)/, (c) => c.toLowerCase()))
    const qualifier = attr(annotation(head, 'Qualifier'))
    const primary = !!annotation(head, 'Primary')
    sites.push({
      ...item(name, 'bean', id + (primary ? ' · @Primary' : ''), head[0].line, name.line),
      names: qualifier ? [id, qualifier] : [id],
      types,
      primary,
      uncertain: conditional || condition(head)
    })
  }
  function injection(part: Token[], first: number, last: number) {
    if (annotation(part, 'Value')) {
      return
    }
    const names = part.filter(
      (t) => !t.name && !modifiers.test(t.text) && t.text !== '[' && t.text !== ']'
    )
    const name = names.at(-1),
      type = names.at(-2)
    if (!type || !name || !/^[\p{L}_$]/u.test(name.text)) {
      return
    }
    const qualifier = attr(annotation(part, 'Qualifier')) ?? attr(annotation(part, 'Resource'))
    sites.push({
      ...item(name, 'inject', `${owner}.${name.text}`, first, last),
      types: [type.text],
      names: qualifier ? [qualifier] : [],
      uncertain: conditional
    })
  }
  function member(part: Token[]) {
    const open = part.findIndex((t) => t.text === '(')
    const head = open === -1 ? part : part.slice(0, open)
    const name = head.at(-1)
    if (!name || head.some((t) => t.text === '=')) {
      return
    }
    const inject = head.some((t) => ['Autowired', 'Resource', 'Inject'].includes(t.name ?? ''))
    if (open === -1) {
      if (inject) {
        injection(segments(head)[0], head[0].line, name.line)
      }
      return
    }
    const factory = annotation(head, 'Bean')
    if (factory && head.length >= 2) {
      bean(head, name, [head.at(-2)!.text], factory, true)
    }
    const close = part.findIndex((t) => t.text === ')')
    if (
      owner &&
      name.text === 'main' &&
      head.at(-2)?.text === 'void' &&
      head.some((t) => t.text === 'public') &&
      head.some((t) => t.text === 'static') &&
      close > open
    ) {
      const parameter = part
        .slice(open + 1, close)
        .filter((t) => !t.name && t.text !== 'final')
        .map((t) => t.text)
        .join(' ')
      if (
        /^(?:java \. lang \. )?String (?:\[ \] [\p{L}_$][\p{L}\p{N}_$]*|\. \. \. [\p{L}_$][\p{L}\p{N}_$]*|[\p{L}_$][\p{L}\p{N}_$]* \[ \])$/u.test(
          parameter
        )
      ) {
        const qualified = packageName ? `${packageName}.${owner}` : owner
        sites.push({ ...item(name, 'main', qualified), springBoot })
      }
    }
    if (close > open && (inject || factory || (managed && name.text === owner))) {
      for (const param of segments(part.slice(open + 1, close))) {
        if (!param.length) {
          continue
        }
        injection(
          param,
          param[0].line === part[open].line ? head[0].line : param[0].line,
          param.at(-1)!.line
        )
      }
    }
    const route = head.find(mapping)
    if (!route || (!controller && !client)) {
      return
    }
    const method =
      route.name === 'RequestMapping'
        ? (/RequestMethod\.(\w+)/.exec(route.args ?? '')?.[1] ?? 'GET')
        : route.name!.replace('Mapping', '').toUpperCase()
    const path =
      `/${prefix}/${attr(route, 'value|path') ?? ''}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
    sites.push({
      ...item(name, client ? 'client' : 'route', `${method} ${path}`, route.line, name.line),
      path,
      method,
      service: attr(client, 'value|name|serviceId')
    })
  }
  for (const token of tokens) {
    if (token.text === '{') {
      if (depth === 0) {
        const i = stmt.findIndex((t) => /^(class|interface|record|enum)$/.test(t.text))
        const name = stmt[i + 1]
        if (i !== -1 && name) {
          const annotations = stmt.slice(0, i)
          owner = name.text
          springBoot = !!annotation(annotations, 'SpringBootApplication')
          client = annotation(annotations, 'FeignClient')
          controller = annotations.some((t) => /^(Rest)?Controller$/.test(t.name ?? ''))
          conditional = condition(annotations)
          const mark = annotations.find((t) =>
            /^(Component|Configuration|Repository|Service|Controller|RestController|SpringBootApplication)$/.test(
              t.name ?? ''
            )
          )
          managed = !!mark
          prefix = `${attr(client, 'path', false) ?? ''}/${
            attr(annotations.find(mapping), 'value|path') ?? ''
          }`
          if (mark) {
            const parents = stmt.findIndex((t) => t.text === 'implements' || t.text === 'extends')
            const types =
              parents === -1
                ? []
                : segments(stmt.slice(parents + 1)).flatMap((group) => {
                    const parent = group.at(-1)
                    return parent ? [parent.text] : []
                  })
            bean(annotations, name, [owner, ...types], mark)
          }
        }
      } else if (depth === 1) {
        member(stmt)
      }
      depth++
      stmt = []
    } else if (token.text === '}') {
      depth--
      stmt = []
    } else if (token.text === ';') {
      if (depth === 0 && stmt[0]?.text === 'package') {
        packageName = stmt
          .slice(1)
          .map((t) => t.text)
          .join('')
      }
      if (depth === 1) {
        member(stmt)
      }
      stmt = []
    } else if (depth <= 1) {
      stmt.push(token)
    }
  }
  return sites
}

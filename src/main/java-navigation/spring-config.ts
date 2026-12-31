import { isMap, isScalar, LineCounter, parseAllDocuments } from 'yaml'
import type { SymbolSite } from './spring-symbols'

export function configSites(
  doc: Pick<SymbolSite, 'filePath' | 'relativePath' | 'module'>,
  text: string
) {
  const sites: SymbolSite[] = []
  function add(key: string, line: number, column: number, value: unknown) {
    if (key.length > 300) {
      return
    }
    sites.push({
      ...doc,
      kind: 'property',
      label: key,
      types: [],
      names: [key],
      line,
      column,
      first: line,
      last: line,
      service:
        key === 'spring.application.name' && typeof value === 'string' && !value.includes('${')
          ? value.trim()
          : undefined
    })
  }
  if (doc.filePath.endsWith('.properties')) {
    text.split(/\r?\n/).forEach((row, i) => {
      const m = /^\s*([\w.-]+)(?:\s*[=:]\s*|\s+)(.*)$/.exec(row)
      if (m) {
        add(m[1], i + 1, row.indexOf(m[1]) + 1, m[2])
      }
    })
  } else {
    const counter = new LineCounter()
    function visit(node: unknown, prefix: string, depth: number) {
      if (!isMap(node) || depth > 32) {
        return
      }
      for (const pair of node.items) {
        if (!isScalar(pair.key) || !pair.key.range) {
          continue
        }
        const key = prefix + String(pair.key.value)
        if (isMap(pair.value)) {
          visit(pair.value, `${key}.`, depth + 1)
        } else {
          const pos = counter.linePos(pair.key.range[0])
          add(key, pos.line, pos.col, isScalar(pair.value) ? pair.value.value : null)
        }
      }
    }
    for (const document of parseAllDocuments(text, {
      lineCounter: counter,
      logLevel: 'silent',
      schema: 'core'
    })) {
      if (!document.errors.length) {
        visit(document.contents, '', 0)
      }
    }
  }
  return sites
}

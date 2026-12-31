import type * as Monaco from 'monaco-editor'
import type { QueryResult } from '../../../../shared/database'
import { keywords, sqlAt, sqlTokens, tableAliases, type Mapper } from './mapper'
import type { SchemaTarget } from '@/components/database/database-session'

export function mapperCompletions(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  position: Monaco.Position,
  mapper: Mapper,
  schema?: QueryResult
): Monaco.languages.CompletionList | undefined {
  const sql = sqlAt(mapper, model.getOffsetAt(position))
  if (!sql) {
    return
  }
  const prefix = sql.text.slice(0, sql.offset)
  if (
    /[#$]\{[^}]*$/.test(prefix) ||
    (model.getLanguageId() === 'xml' &&
      /<[^>]*$/.test(
        model
          .getLineContent(position.lineNumber)
          .slice(0, position.column - 1)
          .replace(/<!\[CDATA\[/g, '')
      ))
  ) {
    return
  }
  for (const match of sqlTokens(sql.text)) {
    if (match.index >= sql.offset) {
      break
    }
    if (match.index + match[0].length >= sql.offset && /^('|--|\/\*)/.test(match[0])) {
      return
    }
  }
  const word = model.getWordUntilPosition(position)
  const range = new monaco.Range(
    position.lineNumber,
    word.startColumn,
    position.lineNumber,
    word.endColumn
  )
  const aliases = tableAliases(sql.text)
  const qualifier = /([\w$]+)\.\w*$/.exec(prefix)?.[1]?.toLowerCase()
  const table = qualifier && (aliases.get(qualifier) ?? qualifier)
  const from = /\b(?:from|join|into|update)\s+[\w$.]*$/i.test(prefix)
  const suggestions: Monaco.languages.CompletionItem[] = []
  const kind = monaco.languages.CompletionItemKind
  const seen = new Set<string>()
  for (const [catalog, name, column, type] of schema?.rows ?? []) {
    if (!name || !catalog || (model.getLanguageId() === 'java' && /["\\\r\n]/.test(name))) {
      continue
    }
    const full = `${catalog}.${name}`
    if (!seen.has(full) && (!qualifier || qualifier === catalog.toLowerCase())) {
      seen.add(full)
      suggestions.push({
        label: name,
        insertText: name,
        kind: kind.Struct,
        detail: full,
        range,
        sortText: `${from ? '0' : '1'}${name}`
      })
    }
    if (
      !column ||
      (model.getLanguageId() === 'java' && /["\\\r\n]/.test(column)) ||
      from ||
      (table ? table !== name.toLowerCase() : aliases.size > 0 && !aliases.has(name.toLowerCase()))
    ) {
      continue
    }
    suggestions.push({
      label: column,
      insertText: column,
      detail: `${full} · ${type ?? ''}`,
      kind: kind.Field,
      range,
      sortText: `0${column}`
    })
  }
  if (!qualifier) {
    for (const keyword of keywords) {
      suggestions.push({
        label: keyword,
        insertText: keyword,
        range,
        kind: kind.Keyword,
        sortText: `2${keyword}`
      })
    }
  }
  return { suggestions }
}

export function schemaTarget(
  schema: QueryResult | undefined,
  sql: { text: string; offset: number },
  name: string,
  start: number
): SchemaTarget | undefined {
  const aliases = tableAliases(sql.text)
  const qualifier = /([\w$]+)\.$/.exec(sql.text.slice(0, start))?.[1]?.toLowerCase()
  const word = name.toLowerCase()
  const target = qualifier && (aliases.get(qualifier) ?? qualifier)
  const matches = new Map<string, SchemaTarget>()
  for (const [catalog, table, column] of schema?.rows ?? []) {
    if (!catalog || !table) {
      continue
    }
    const key = `${catalog}.${table}`
    if (
      (!qualifier || qualifier === catalog.toLowerCase()) &&
      table.toLowerCase() === (aliases.get(word) ?? word)
    ) {
      matches.set(key, { schema: catalog, table })
    } else if (
      column?.toLowerCase() === word &&
      (target ? target === table.toLowerCase() : aliases.has(table.toLowerCase()))
    ) {
      matches.set(key, { schema: catalog, table, column })
    }
  }
  return matches.size === 1 ? matches.values().next().value : undefined
}

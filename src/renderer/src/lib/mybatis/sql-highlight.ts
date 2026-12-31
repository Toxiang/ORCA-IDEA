import type * as Monaco from 'monaco-editor'
import { keywords, sqlTokens, type Mapper } from './mapper'

export function highlight(monaco: typeof Monaco, model: Monaco.editor.ITextModel, mapper: Mapper) {
  const marks: Monaco.editor.IModelDeltaDecoration[] = []
  for (const { sql, body } of mapper.methods) {
    if (!sql || body === undefined) {
      continue
    }
    for (const token of sqlTokens(sql)) {
      const word = token[0]
      const kind = keywords.has(word.toUpperCase())
        ? 'keyword'
        : word.startsWith("'")
          ? 'string'
          : /^[#$]/.test(word)
            ? 'parameter'
            : /^(--|\/\*)/.test(word)
              ? 'comment'
              : undefined
      if (!kind) {
        continue
      }
      const start = body + token.index
      marks.push({
        range: monaco.Range.fromPositions(
          model.getPositionAt(start),
          model.getPositionAt(start + word.length)
        ),
        options: { inlineClassName: `orca-mapper-${kind}` }
      })
    }
  }
  return marks
}

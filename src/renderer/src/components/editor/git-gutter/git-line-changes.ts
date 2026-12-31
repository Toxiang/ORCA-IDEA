import { diffLines } from 'diff'
import type { editor, IRange } from 'monaco-editor'
import { withoutByteOrderMark } from '../../../../../shared/text/byte-order-mark'

export const MAX_GUTTER_LENGTH = 2 * 1024 * 1024

export type LineChange = {
  kind: 'added' | 'modified' | 'deleted'
  line: number
  oldLine: number
  removed: number
  added: number
  before: string
  after: string
}

export function gitLineChanges(base: string, value: string): LineChange[] {
  if (base.length > MAX_GUTTER_LENGTH || value.length > MAX_GUTTER_LENGTH) {
    return []
  }
  const head = withoutByteOrderMark(base).replace(/\r\n?/g, '\n')
  if (head === value) {
    return []
  }
  if (!head || !value) {
    const lines = (text: string) =>
      text ? text.split('\n').length - Number(text.endsWith('\n')) : 0
    return [
      {
        line: 1,
        oldLine: 1,
        removed: lines(head),
        added: lines(value),
        kind: head ? 'deleted' : 'added',
        before: head,
        after: value
      }
    ]
  }
  const parts = diffLines(head, value, { timeout: 32, maxEditLength: 4000 })
  if (!parts) {
    return []
  }
  let line = 1
  let oldLine = 1
  const changes: LineChange[] = []
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!
    if (!part.removed && !part.added) {
      line += part.count
      oldLine += part.count
      continue
    }
    const original = part.removed ? part : undefined
    const next = parts[i + 1]
    const current = part.added ? part : next?.added ? next : undefined
    if (original && current) {
      i++
    }
    const removed = original?.count ?? 0
    const added = current?.count ?? 0
    changes.push({
      line,
      oldLine,
      removed,
      added,
      kind: !removed ? 'added' : !added ? 'deleted' : 'modified',
      before: original?.value ?? '',
      after: current?.value ?? ''
    })
    line += added
    oldLine += removed
  }
  return changes
}

// Include the trailing line break when present so undoing a deletion preserves blank lines.
export function changeRange(model: editor.ITextModel, change: LineChange): IRange {
  const end = change.line + change.added
  const last = model.getLineCount()
  return {
    startLineNumber: Math.min(last, change.line),
    startColumn: change.line > last ? model.getLineMaxColumn(last) : 1,
    endLineNumber: Math.min(last, end),
    endColumn: end > last ? model.getLineMaxColumn(last) : 1
  }
}

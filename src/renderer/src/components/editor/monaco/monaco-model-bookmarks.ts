import type { editor } from 'monaco-editor'
import type { Monaco } from '@monaco-editor/react'

export type LineBookmark = { line: number; mnemonic?: string }
type ModelBookmarks = {
  list: () => LineBookmark[]
  set: (line: number, mnemonic?: string) => void
  remove: (line: number) => void
}

const bookmarksByModel = new WeakMap<editor.ITextModel, ModelBookmarks>()

function readBookmarks(key: string, lastLine: number): LineBookmark[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(saved)) {
      return []
    }
    return saved.filter(
      (item): item is LineBookmark =>
        Number.isSafeInteger(item?.line) &&
        item.line >= 1 &&
        item.line <= lastLine &&
        (item.mnemonic === undefined ||
          (typeof item.mnemonic === 'string' && /^[A-Z0-9]$/.test(item.mnemonic)))
    )
  } catch {
    return []
  }
}

export function getModelBookmarks(model: editor.ITextModel): ModelBookmarks | undefined {
  return bookmarksByModel.get(model)
}

// Split panes share the model and its host-specific URI, including while the file is retained.
export function installModelBookmarks(model: editor.ITextModel, monaco: Monaco): void {
  if (bookmarksByModel.has(model)) {
    return
  }
  const key = `orca:editor-bookmarks:${model.uri.toString()}`
  let marks = readBookmarks(key, model.getLineCount())
  let ids: string[] = []
  let timer: number | undefined

  function draw(): void {
    ids = model.deltaDecorations(
      ids,
      marks.map(({ line, mnemonic }) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
          lineNumberClassName: 'orca-editor-bookmark',
          lineNumberHoverMessage: mnemonic ? { value: mnemonic } : undefined
        }
      }))
    )
  }

  function persist(): void {
    window.clearTimeout(timer)
    timer = undefined
    try {
      if (marks.length) {
        localStorage.setItem(key, JSON.stringify(marks))
      } else {
        localStorage.removeItem(key)
      }
    } catch {
      // Storage may be unavailable. The live model still tracks bookmarks.
    }
  }

  function replace(next: LineBookmark[]): void {
    marks = next.sort((a, b) => a.line - b.line)
    draw()
    persist()
  }

  if (marks.length) {
    draw()
  }
  model.onDidChangeContent((event) => {
    if (!marks.length) {
      return
    }
    if (event.isFlush) {
      replace(marks.filter(({ line }) => line <= model.getLineCount()))
      return
    }
    const moved = new Map<number, LineBookmark>()
    for (const [index, id] of ids.entries()) {
      const line = model.getDecorationRange(id)?.startLineNumber
      if (line && !moved.get(line)?.mnemonic) {
        moved.set(line, { line, mnemonic: marks[index].mnemonic })
      }
    }
    if (moved.size !== marks.length) {
      replace([...moved.values()])
    } else if (marks.some(({ line }) => !moved.has(line))) {
      marks = [...moved.values()]
      window.clearTimeout(timer)
      timer = window.setTimeout(persist, 300)
    }
  })
  model.onWillDispose(() => {
    if (timer !== undefined) {
      persist()
    }
  })
  const bookmarks: ModelBookmarks = {
    list: () => marks,
    set: (line, mnemonic) => {
      const next = marks.filter((mark) => mark.line !== line)
      replace([...next, { line, mnemonic }])
    },
    remove: (line) => replace(marks.filter((mark) => mark.line !== line))
  }
  bookmarksByModel.set(model, bookmarks)
}

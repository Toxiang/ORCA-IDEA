import { useLayoutEffect, useRef, useState } from 'react'
import type { editor } from 'monaco-editor'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { useTranslate } from '@/i18n/use-translate'
import { GitChangePreview } from './GitChangePreview'
import { changeRange, type LineChange } from './git-line-changes'
import { useGitLineChanges, type ChangeSnapshot } from './use-git-line-changes'
import './git-change-gutter.css'

type Editor = editor.IStandaloneCodeEditor
type Marker = { index: number; top: number; height: number }

function visibleMarkers(ed: Editor, snapshot: ChangeSnapshot): Marker[] {
  const { model, changes } = snapshot
  const ranges = ed.getVisibleRanges()
  const height = ed.getLayoutInfo().height
  const scroll = ed.getScrollTop()
  const markers: Marker[] = []
  let index = 0
  for (const range of ranges) {
    for (; index < changes.length; index++) {
      const change = changes[index]!
      const start = Math.min(change.line, model.getLineCount())
      if (start > range.endLineNumber) {
        break
      }
      const end = start + Math.max(0, change.added - 1)
      if (end < range.startLineNumber) {
        continue
      }
      const deleted = !change.added
      const y =
        change.line > model.getLineCount()
          ? ed.getBottomForLineNumber(start)
          : ed.getTopForLineNumber(start)
      const top = Math.max(0, y - scroll - (deleted ? 5 : 0))
      const bottom = Math.min(
        height,
        deleted ? y - scroll + 5 : ed.getBottomForLineNumber(end) - scroll
      )
      if (bottom > top) {
        markers.push({ index, top, height: bottom - top })
      }
    }
  }
  return markers
}

function current(ed: Editor, { model, version }: ChangeSnapshot) {
  return !model.isDisposed() && ed.getModel() === model && model.getVersionId() === version
}

function restore(ed: Editor, snapshot: ChangeSnapshot, change: LineChange) {
  if (!current(ed, snapshot) || ed.getOption(monaco.editor.EditorOption.readOnly)) {
    return
  }
  const range = changeRange(snapshot.model, change)
  if (
    snapshot.model.getValueInRange(range, monaco.editor.EndOfLinePreference.LF) !== change.after
  ) {
    return
  }
  ed.pushUndoStop()
  ed.executeEdits('orca.git.restoreBlock', [{ range, text: change.before }])
  ed.pushUndoStop()
  ed.focus()
}

function Markers({ ed, snapshot }: { ed: Editor; snapshot: ChangeSnapshot }) {
  const t = useTranslate()
  const root = useRef<HTMLDivElement>(null)
  const [{ markers, layout, lineHeight }, setView] = useState(() => ({
    markers: [] as Marker[],
    layout: ed.getLayoutInfo(),
    lineHeight: ed.getOption(monaco.editor.EditorOption.lineHeight)
  }))
  const [selected, select] = useState<number | null>(null)
  const { changes, model } = snapshot
  const change = selected === null ? undefined : changes[selected]
  const marker = markers.find((m) => m.index === selected)
  const label = {
    added: t('editorGutter.added', 'Added lines'),
    modified: t('editorGutter.modified', 'Modified lines'),
    deleted: t('editorGutter.deleted', 'Deleted lines')
  }
  useLayoutEffect(() => {
    const win = root.current!.ownerDocument.defaultView!
    let frame = 0
    const draw = () => {
      frame = 0
      if (current(ed, snapshot)) {
        const visible = visibleMarkers(ed, snapshot)
        setView({
          markers: visible,
          layout: ed.getLayoutInfo(),
          lineHeight: ed.getOption(monaco.editor.EditorOption.lineHeight)
        })
        select((previous) =>
          previous !== null && visible.some((item) => item.index === previous) ? previous : null
        )
      }
    }
    const schedule = () => {
      if (!frame) {
        frame = win.requestAnimationFrame(draw)
      }
    }
    draw()
    const subs = [
      ed.onDidScrollChange(schedule),
      ed.onDidLayoutChange(schedule),
      ed.onDidChangeHiddenAreas(schedule),
      ed.onDidContentSizeChange(schedule)
    ]
    return () => {
      win.cancelAnimationFrame(frame)
      for (const sub of subs) {
        sub.dispose()
      }
    }
  }, [ed, snapshot])

  useLayoutEffect(() => {
    if (!change) {
      return
    }
    const doc = root.current!.ownerDocument
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) {
        select(null)
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        select(null)
        ed.focus()
      }
    }
    const highlight = ed.createDecorationsCollection(
      change.added
        ? [
            {
              range: new monaco.Range(change.line, 1, change.line + change.added - 1, 1),
              options: { isWholeLine: true, className: 'orca-git-active-lines' }
            }
          ]
        : []
    )
    doc.addEventListener('pointerdown', outside, true)
    doc.addEventListener('keydown', escape, true)
    return () => {
      doc.removeEventListener('pointerdown', outside, true)
      doc.removeEventListener('keydown', escape, true)
      highlight.clear()
    }
  }, [change, ed])

  function move(index: number) {
    const target = changes[index]
    if (!target || !current(ed, snapshot)) {
      return
    }
    ed.revealLineInCenterIfOutsideViewport(
      Math.min(target.line, model.getLineCount()),
      monaco.editor.ScrollType.Immediate
    )
    select(index)
  }
  const left = Math.min(layout.lineNumbersLeft + layout.lineNumbersWidth, layout.width * 0.12)
  const below = marker ? Math.min(marker.top + marker.height, marker.top + 4 * lineHeight) : 0
  const above =
    marker &&
    layout.height - below < Math.min(210, layout.height / 2) &&
    marker.top > layout.height - below
  return (
    <div
      ref={root}
      className="pointer-events-none absolute inset-0 z-10 overflow-clip"
      data-git-change-gutter=""
    >
      {markers.map(({ index, top, height }) => {
        const block = changes[index]!
        return (
          <button
            type="button"
            key={index}
            className="orca-git-line-marker"
            data-git-line={block.line}
            data-git-kind={block.kind}
            aria-expanded={index === selected}
            aria-label={`${label[block.kind]} · ${block.line}`}
            style={{ top, height, left: Math.max(10, layout.lineNumbersLeft) }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => select(index === selected ? null : index)}
          />
        )
      })}
      {change && marker && selected !== null && (
        <div
          key={selected}
          role="dialog"
          aria-label={label[change.kind]}
          data-git-change-preview={change.kind}
          className="pointer-events-auto absolute flex w-max max-w-full flex-col overflow-auto rounded-md border border-floating-border bg-popover text-popover-foreground shadow-floating"
          style={{
            left,
            maxWidth: Math.min(860, layout.width - left - 8),
            maxHeight: Math.max(
              60,
              Math.min(360, (above ? marker.top : layout.height - below) - 4)
            ),
            ...(above ? { bottom: `calc(100% - ${marker.top}px)` } : { top: below })
          }}
        >
          <GitChangePreview
            change={change}
            language={model.getLanguageId()}
            index={selected}
            count={changes.length}
            readOnly={ed.getOption(monaco.editor.EditorOption.readOnly)}
            move={move}
            close={() => {
              select(null)
              ed.focus()
            }}
            revert={() => restore(ed, snapshot, change)}
          />
        </div>
      )}
    </div>
  )
}

export function GitChangeGutter({ ed, fileId }: { ed: Editor; fileId: string }) {
  const snapshot = useGitLineChanges(ed, fileId)
  return snapshot && current(ed, snapshot) ? (
    <Markers ed={ed} snapshot={snapshot} key={snapshot.version} />
  ) : null
}

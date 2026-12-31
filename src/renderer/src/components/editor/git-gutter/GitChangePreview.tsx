import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, Undo2, X, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { editorTypographyTextStyle } from '@/lib/editor/appearance/editor-typography'
import { useEditorTypography } from '@/lib/editor/appearance/use-editor-typography'
import { useMonacoColorizedLines } from '../monaco/MonacoCodeExcerpt'
import type { LineChange } from './git-line-changes'

function Action({
  icon: Icon,
  label,
  action,
  disabled
}: {
  icon: LucideIcon
  label: string
  action: () => void
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={label}
          disabled={disabled}
          onClick={action}
        >
          <Icon aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function CodeRows({ change, language }: { change: LineChange; language: string }) {
  const t = useTranslate()
  const typography = useEditorTypography()
  const rows = useMemo(() => {
    const lines = (value: string, count: number, start: number, sign: string) =>
      value.split('\n', Math.min(count, 150)).map((text, index) => ({
        text: text.length > 2000 ? `${text.slice(0, 2000)}…` : text,
        line: start + index,
        sign
      }))
    return [
      ...lines(change.before, change.removed, change.oldLine, '−'),
      ...lines(change.after, change.added, change.line, '+')
    ]
  }, [change])
  const text = useMemo(() => rows.map((row) => row.text), [rows])
  const html = useMonacoColorizedLines(text, language)
  return (
    <div
      className="code-editor-colors editor-typography-surface scrollbar-sleek min-h-0 overflow-auto overscroll-contain bg-editor-surface py-1"
      style={editorTypographyTextStyle(typography)}
    >
      <div className="w-max min-w-full">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex"
            data-git-change-side={row.sign === '+' ? 'after' : 'before'}
          >
            <span className="sticky left-0 flex shrink-0 gap-2 px-2 select-none">
              <span className="min-w-[3ch] text-right text-muted-foreground tabular-nums">
                {row.line}
              </span>
              {row.sign}
            </span>
            {html[i] ? (
              <code className="whitespace-pre px-2" dangerouslySetInnerHTML={{ __html: html[i] }} />
            ) : (
              <code className="whitespace-pre px-2">{row.text || ' '}</code>
            )}
          </div>
        ))}
      </div>
      {rows.length < change.added + change.removed && (
        <div className="sticky left-0 px-2 text-xs text-muted-foreground">
          {t('editorGutter.limited', 'Showing up to 150 lines per side')}
        </div>
      )}
    </div>
  )
}

type PreviewProps = {
  change: LineChange
  language: string
  index: number
  count: number
  readOnly: boolean
  move: (index: number) => void
  revert: () => void
  close: () => void
}

export function GitChangePreview({
  change,
  language,
  index,
  count,
  move,
  revert,
  readOnly,
  close
}: PreviewProps) {
  const t = useTranslate()
  const [copy, setCopy] = useState<'ready' | 'done' | 'error'>('ready')
  const [confirm, setConfirm] = useState(false)
  const copyBefore = async () => {
    try {
      await window.api.ui.writeClipboardText(change.before)
      setCopy('done')
    } catch {
      setCopy('error')
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-1 py-0.5 text-xs">
        <Action
          icon={ArrowUp}
          label={t('editorGutter.previousChange', 'Previous change')}
          disabled={index === 0}
          action={() => move(index - 1)}
        />
        <Action
          icon={ArrowDown}
          label={t('editorGutter.nextChange', 'Next change')}
          disabled={index === count - 1}
          action={() => move(index + 1)}
        />
        <span className="px-1 text-muted-foreground tabular-nums">
          {index + 1} / {count}
        </span>
        <span className="mx-1 h-4 w-px bg-border" />
        {!readOnly && (
          <Action
            icon={Undo2}
            label={t('editorGutter.rollbackChange', 'Revert this change')}
            action={() => setConfirm(true)}
          />
        )}
        {change.removed > 0 && (
          <Action
            icon={copy === 'done' ? Check : Copy}
            label={t('editorGutter.copyBefore', 'Copy original lines')}
            action={() => void copyBefore()}
          />
        )}
        <span className="mx-1 font-mono text-2xs text-muted-foreground">
          HEAD → {t('editorGutter.current', 'Current')}
        </span>
        {change.removed > 0 && (
          <span className="px-1 text-(--diff-removed)">−{change.removed}</span>
        )}
        {change.added > 0 && <span className="px-1 text-(--diff-added)">+{change.added}</span>}
        <span className="ml-auto" />
        <Action icon={X} label={t('editorGutter.closeChange', 'Close preview')} action={close} />
      </div>
      {copy === 'error' && (
        <p role="status" className="px-2 text-xs text-destructive">
          {t('editorGutter.copyError', 'Could not copy the original lines')}
        </p>
      )}
      {confirm && (
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1 text-xs">
          <span className="mr-auto">
            {t('editorGutter.confirmChange', 'Restore this block to HEAD in the editor?')}
          </span>
          <Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>
            {t('editorGutter.cancelChange', 'Cancel')}
          </Button>
          <Button size="xs" onClick={revert}>
            {t('editorGutter.restoreChange', 'Restore block')}
          </Button>
        </div>
      )}
      <CodeRows change={change} language={language} />
    </>
  )
}

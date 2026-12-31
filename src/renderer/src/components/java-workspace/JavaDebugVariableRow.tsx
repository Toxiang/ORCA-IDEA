import { Pencil, Pin, Tag, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { objectMarkKey, pinnedFieldKey } from '@/lib/java-workspace/java-debug-persistence'
import type { JavaRunView, JavaVariable } from '../../../../shared/java-navigation/java-run'
import { JavaDebugEditDialog, type JavaEditBinding } from './JavaDebugEditDialog'
import {
  JavaObjectRow,
  type JavaVariableExpand,
  type JavaVariableListRenderer
} from './JavaDebugObjectRow'

type Expand = JavaVariableExpand
type RenderVariableList = JavaVariableListRenderer

export function JavaVariableRow({
  variable,
  expand,
  run,
  renderList
}: {
  variable: JavaVariable
  expand: Expand
  run: JavaRunView
  renderList: RenderVariableList
}): React.JSX.Element {
  const t = useTranslate()
  const sessionId = run.session?.id ?? ''
  const canEdit = Boolean(variable.target && run.session?.kind !== 'attach')
  const canMark = Boolean(variable.objectId && sessionId)
  const mark = canMark ? run.objectMarks[objectMarkKey(sessionId, variable.objectId!)] : undefined
  const isPinned = Boolean(
    variable.ownerType &&
    variable.fieldName &&
    run.pinnedFields.includes(pinnedFieldKey(variable.ownerType, variable.fieldName))
  )
  const [markOpen, setMarkOpen] = useState(false)
  const [markLabel, setMarkLabel] = useState(mark ?? variable.value)
  const [markError, setMarkError] = useState('')
  const [editBinding, setEditBinding] = useState<JavaEditBinding | null>(null)

  const content = (
    <span
      data-java-variable-name={variable.name}
      data-java-variable-value={variable.value}
      data-java-variable-target={variable.target ?? ''}
      className="min-w-0 break-all whitespace-pre-wrap"
    >
      <span className="text-muted-foreground">{variable.name} = </span>
      {variable.value}
      {mark && (
        <span
          data-object-mark={mark}
          className="ml-1 rounded bg-accent px-1 font-sans text-2xs text-accent-foreground"
        >
          {mark}
        </span>
      )}
    </span>
  )
  const actions = (
    <span className="flex shrink-0 items-center gap-0.5">
      {canEdit && (
        <Button
          size="icon-xs"
          variant="ghost"
          data-testid="java-edit-variable"
          data-java-edit-target={variable.target}
          aria-label={t('javaRun.inspect.editValue', 'Edit value')}
          title={t('javaRun.inspect.editValue', 'Edit value')}
          onClick={() => {
            const session = run.session
            if (!session?.pauseId || !variable.target || session.kind === 'attach') {
              return
            }
            setEditBinding({
              sessionId: session.id,
              pauseId: session.pauseId,
              target: variable.target
            })
          }}
        >
          <Pencil aria-hidden />
        </Button>
      )}
      {variable.ownerType && variable.fieldName && (
        <Button
          size="icon-xs"
          variant="ghost"
          data-testid="java-pin-field"
          aria-label={
            isPinned
              ? t('javaRun.inspect.unpinField', 'Unpin field')
              : t('javaRun.inspect.pinField', 'Pin field')
          }
          title={
            isPinned
              ? t('javaRun.inspect.unpinField', 'Unpin field')
              : t('javaRun.inspect.pinField', 'Pin field')
          }
          aria-pressed={isPinned}
          onClick={() => run.togglePinnedField(variable.ownerType!, variable.fieldName!)}
        >
          <Pin className={isPinned ? 'fill-current' : undefined} aria-hidden />
        </Button>
      )}
      {canMark && !mark && (
        <Button
          size="icon-xs"
          variant="ghost"
          data-testid="java-mark-object"
          aria-label={t('javaRun.inspect.markObject', 'Mark object')}
          title={t('javaRun.inspect.markObject', 'Mark object')}
          onClick={() => {
            setMarkLabel(variable.value)
            setMarkError('')
            setMarkOpen(true)
          }}
        >
          <Tag aria-hidden />
        </Button>
      )}
      {canMark && mark && (
        <Button
          size="icon-xs"
          variant="ghost"
          data-testid="java-unmark-object"
          aria-label={t('javaRun.inspect.unmarkObject', 'Remove object mark')}
          title={t('javaRun.inspect.unmarkObject', 'Remove object mark')}
          onClick={() => run.unmarkObject(sessionId, variable.objectId!)}
        >
          <X aria-hidden />
        </Button>
      )}
    </span>
  )

  const dialogs = (
    <>
      {markOpen && variable.objectId && sessionId && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setMarkOpen(false)
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('javaRun.inspect.markObject', 'Mark object')}</DialogTitle>
              <DialogDescription className="font-mono break-all">
                {variable.value}
              </DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-3 text-xs"
              onSubmit={(event) => {
                event.preventDefault()
                const label = markLabel.trim()
                if (!label) {
                  setMarkError(t('javaRun.inspect.markRequired', 'Enter a label for the object'))
                  return
                }
                run.markObject(sessionId, variable.objectId!, label)
                setMarkOpen(false)
              }}
            >
              <label className="grid gap-1">
                {t('javaRun.inspect.markLabel', 'Object label')}
                <Input
                  variant="code"
                  density="compact"
                  data-testid="java-mark-input"
                  maxLength={64}
                  value={markLabel}
                  autoFocus
                  onChange={(event) => {
                    setMarkLabel(event.target.value)
                    setMarkError('')
                  }}
                />
              </label>
              {markError && (
                <p role="alert" className="text-destructive">
                  {markError}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setMarkOpen(false)}>
                  {t('javaRun.inspect.cancel', 'Cancel')}
                </Button>
                <Button type="submit">{t('javaRun.inspect.markConfirm', 'Mark')}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {editBinding && canEdit && (
        <JavaDebugEditDialog
          variable={variable}
          binding={editBinding}
          run={run}
          onClose={() => setEditBinding(null)}
        />
      )}
    </>
  )

  if (variable.ref === undefined) {
    return (
      <>
        <div className="flex min-h-6 items-start gap-1 py-1 pr-1 pl-6 select-text">
          <span className="min-w-0 flex-1">{content}</span>
          {actions}
        </div>
        {dialogs}
      </>
    )
  }
  return (
    <>
      <JavaObjectRow
        reference={variable.ref}
        expand={expand}
        renderList={renderList}
        content={content}
        actions={actions}
      />
      {dialogs}
    </>
  )
}

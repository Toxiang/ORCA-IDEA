import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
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
import type { JavaRunView, JavaVariable } from '../../../../shared/java-navigation/java-run'

export type JavaEditBinding = {
  sessionId: string
  pauseId: number
  target: string
}

function editableInitial(variable: JavaVariable): string {
  if (variable.declaredType === 'java.lang.String') {
    const value = variable.value
    if (value.startsWith('"') && value.endsWith('"')) {
      return value.slice(1, -1)
    }
  }
  if (variable.declaredType === 'char') {
    const value = variable.value
    if (value.length === 3 && value.startsWith("'") && value.endsWith("'")) {
      return value.slice(1, -1)
    }
  }
  return variable.value
}

function displayNewValue(typeName: string | undefined, value: string): string {
  if (typeName === 'java.lang.String') {
    return `"${value}"`
  }
  if (typeName === 'char') {
    return `'${value}'`
  }
  return value
}

export function JavaDebugEditDialog({
  variable,
  binding,
  run,
  onClose
}: {
  variable: JavaVariable
  binding: JavaEditBinding
  run: JavaRunView
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [editValue, setEditValue] = useState(() => editableInitial(variable))
  const [editError, setEditError] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const stale =
    run.session?.id !== binding.sessionId ||
    run.session.status !== 'paused' ||
    run.session.pauseId !== binding.pauseId

  useEffect(() => {
    if (stale) {
      onClose()
    }
  }, [stale, onClose])

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !editBusy) {
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('javaRun.inspect.editValue', 'Edit value')}</DialogTitle>
          <DialogDescription className="font-mono break-all">
            {variable.name} · {variable.declaredType}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3 text-xs"
          onSubmit={(event) => {
            event.preventDefault()
            if (editBusy) {
              return
            }
            if (stale) {
              setEditError(
                t(
                  'javaRun.inspect.staleEdit',
                  'The session, pause, or frame changed. Reopen the edit dialog.'
                )
              )
              return
            }
            setEditBusy(true)
            setEditError('')
            void run
              .modify({
                sessionId: binding.sessionId,
                pauseId: binding.pauseId,
                target: binding.target,
                value: editValue
              })
              .then((result) => {
                toast.success(
                  t('javaRun.inspect.valueChanged', 'Changed {{old}} → {{new}}', {
                    old: result.oldValue,
                    new: result.newValue
                  })
                )
                onClose()
              })
              .catch((cause: unknown) => {
                setEditError(cause instanceof Error ? cause.message : String(cause))
              })
              .finally(() => setEditBusy(false))
          }}
        >
          <div className="grid gap-1">
            <span className="text-muted-foreground">
              {t('javaRun.inspect.oldValue', 'Old value')}
            </span>
            <code data-testid="java-edit-old" className="rounded bg-muted px-1.5 py-1 break-all">
              {variable.value}
            </code>
          </div>
          <label className="grid gap-1">
            {t('javaRun.inspect.newValue', 'New value')}
            <Input
              variant="code"
              density="compact"
              data-testid="java-edit-input"
              maxLength={4096}
              value={editValue}
              disabled={editBusy || stale}
              autoFocus
              onChange={(event) => {
                setEditValue(event.target.value)
                setEditError('')
              }}
            />
          </label>
          <div className="grid gap-1">
            <span className="text-muted-foreground">{t('javaRun.inspect.preview', 'Preview')}</span>
            <code
              data-testid="java-edit-preview"
              className="rounded bg-muted px-1.5 py-1 break-all"
            >
              {variable.value} → {displayNewValue(variable.declaredType, editValue)}
            </code>
          </div>
          {stale && (
            <p role="alert" className="break-words text-destructive">
              {t(
                'javaRun.inspect.staleEdit',
                'The session, pause, or frame changed. Reopen the edit dialog.'
              )}
            </p>
          )}
          {editError && !stale && (
            <p role="alert" className="break-words text-destructive">
              {editError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={editBusy} onClick={onClose}>
              {t('javaRun.inspect.cancel', 'Cancel')}
            </Button>
            <Button type="submit" data-testid="java-edit-confirm" disabled={editBusy || stale}>
              {editBusy && <LoaderCircle className="animate-spin" aria-hidden />}
              {t('javaRun.inspect.applyValue', 'Apply')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

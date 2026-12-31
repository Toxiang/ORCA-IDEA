import { useState, useEffect, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { previewEvent, type JavaEditPreview } from '@/lib/editor/navigation/java-edit-preview'
import type { JavaFix } from '../../../../shared/java-navigation/java-tools'
export function JavaEditDialog({ worktreeId }: { worktreeId: string }) {
  const [request, setRequest] = useState<JavaEditPreview>()
  useEffect(() => {
    function show(event: Event) {
      const detail = (event as CustomEvent<JavaEditPreview>).detail
      if (detail.worktreeId === worktreeId) {
        setRequest(detail)
      }
    }
    window.addEventListener(previewEvent, show)
    return () => window.removeEventListener(previewEvent, show)
  }, [worktreeId])
  return request?.worktreeId === worktreeId ? (
    <Preview request={request} close={() => setRequest(undefined)} />
  ) : null
}
function Preview({ request, close }: { request: JavaEditPreview; close: () => void }) {
  const t = useTranslate()
  const [name, setName] = useState(request.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fixes, setFixes] = useState<JavaFix[]>()
  const [index, setIndex] = useState(0)
  const fix = fixes?.[index]
  const load = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      setFixes(await request.load(name.trim()))
      setIndex(0)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }, [name, request])
  useEffect(() => {
    if (request.name === undefined) {
      void load()
    }
  }, [request.name, load])
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>{request.title}</DialogTitle>
        <DialogDescription>
          {t('javaRun.tools.previewInfo', 'Review changes before applying to editor buffers.')}
        </DialogDescription>
        {request.name !== undefined && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void load()
            }}
          >
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setFixes(undefined)
              }}
              disabled={busy}
            />
            <Button type="submit" disabled={busy || !name.trim() || name === request.name}>
              {t('javaRun.tools.preview', 'Preview')}
            </Button>
          </form>
        )}
        {busy && <span role="status">…</span>}
        {error && (
          <p role="alert" className="break-all text-xs text-destructive">
            {error}
          </p>
        )}
        {fixes?.length === 0 && (
          <p className="text-xs text-muted-foreground">
            {t('javaRun.tools.noEdits', 'No applicable edits')}
          </p>
        )}
        {fixes && fixes.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {fixes.map((f, i) => (
              <Button
                key={i}
                size="xs"
                variant={i === index ? 'secondary' : 'ghost'}
                onClick={() => setIndex(i)}
              >
                {f.title}
              </Button>
            ))}
          </div>
        )}
        {fix?.files.map((f) => {
          const lines = f.before.split('\n')
          return (
            <div key={f.filePath} className="space-y-1 text-xs">
              <div className="break-all font-medium">
                {f.relativePath} · {f.edits.length}
              </div>
              {f.edits.slice(0, 60).map(({ range: { start, end }, newText }, i) => (
                <pre
                  key={i}
                  className="max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono whitespace-pre-wrap"
                >
                  {start.line + 1} − {lines.slice(start.line, end.line + 1).join('\n')}
                  <br />
                  {[
                    '    + ',
                    lines[start.line]?.slice(0, start.character),
                    newText,
                    lines[end.line]?.slice(end.character)
                  ].join('')}
                </pre>
              ))}
              {f.edits.length > 60 && <span>+{f.edits.length - 60} …</span>}
            </div>
          )
        })}
        <DialogFooter className="sticky bottom-0 bg-background py-2">
          <Button variant="outline" onClick={close}>
            {t('javaRun.tools.cancelEdit', 'Cancel')}
          </Button>
          <Button
            disabled={!fix || busy}
            onClick={() => {
              if (fix) {
                setBusy(true)
                void request
                  .apply(fix)
                  .then(close)
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false))
              }
            }}
          >
            {t('javaRun.tools.applyEdit', 'Apply to editors')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

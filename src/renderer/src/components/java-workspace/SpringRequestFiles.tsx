import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { joinWorktreePath } from '@/lib/editor/navigation/import-candidate-paths'
import { formatRequest, parseRequests, validHttpFile, type HttpDraft } from './spring-request'

export function SpringRequestFiles({
  root,
  draft,
  onLoad,
  close
}: {
  root: string
  draft?: HttpDraft
  onLoad: (request: HttpDraft) => void
  close: () => void
}) {
  const t = useTranslate()
  const [name, setName] = useState('request.http')
  const [error, setError] = useState('')
  const [choices, setChoices] = useState<HttpDraft[]>([])
  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<string[]>()

  async function perform(file?: string) {
    setBusy(true)
    setError('')
    try {
      const directory = await window.api.fs.readDir({ dirPath: root })
      const entries = directory
        .filter((item) => !item.isDirectory && !item.isSymlink && validHttpFile(item.name))
        .map((item) => item.name)
      if (!file) {
        setFiles(entries)
        return
      }
      const filePath = joinWorktreePath(root, file)
      if (draft) {
        const conflict = t(
          'springHttp.conflict',
          'Choose a new file name. Existing files are kept.'
        )
        if (directory.some((item) => item.name.toLowerCase() === file.toLowerCase())) {
          setError(conflict)
          return
        }
        const result = await window.api.fs.writeFile({
          filePath,
          content: formatRequest(draft),
          diskPrecondition: {
            expectedSignature: 'missing',
            allowMissing: true,
            requireLosslessUtf8: true
          }
        })
        if (!result.ok) {
          setError(conflict)
          return
        }
        close()
      } else {
        if (!entries.includes(file)) {
          setError(t('springHttp.noFile', 'Choose an existing workspace .http file.'))
          return
        }
        const data = await window.api.fs.readFile({ filePath })
        const parsed =
          data.isBinary || data.content.length > 2 * 1024 * 1024 ? [] : parseRequests(data.content)
        if (!parsed.length) {
          setError(
            t(
              'springHttp.invalidFile',
              'Use local HTTP requests with an explicit port, JSON bodies and placeholders for credentials. Separate requests with ###.'
            )
          )
          return
        }
        if (parsed.length === 1) {
          onLoad(parsed[0])
        } else {
          setChoices(parsed)
        }
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent size="form" scrollable busy={busy}>
        <DialogHeader>
          <DialogTitle>
            {draft ? t('springHttp.save', 'Save .http') : t('springHttp.load', 'Load .http')}
          </DialogTitle>
          <DialogDescription>
            {draft
              ? t(
                  'springHttp.saveHint',
                  'Create a file at the workspace root. Review the template below. Only placeholders will be saved for variables.'
                )
              : t(
                  'springHttp.loadHint',
                  'Select a file at the workspace root. Review before sending.'
                )}
          </DialogDescription>
        </DialogHeader>
        <Input
          variant="code"
          aria-label={t('springHttp.file', 'File name')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setChoices([])
            setError('')
          }}
        />
        {!draft && (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void perform()}>
              {t('springHttp.list', 'Browse workspace files')}
            </Button>
            {files && (
              <div className="scrollbar-sleek max-h-40 overflow-auto">
                {files.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t('springHttp.empty', 'No .http files found.')}
                  </p>
                )}
                {files.map((file) => (
                  <Button
                    key={file}
                    size="sm"
                    variant="ghost"
                    className="w-full justify-start"
                    disabled={busy}
                    onClick={() => {
                      setName(file)
                      setChoices([])
                      void perform(file)
                    }}
                  >
                    <span className="truncate">{file}</span>
                  </Button>
                ))}
              </div>
            )}
            {choices.length > 0 && (
              <div className="scrollbar-sleek max-h-48 overflow-auto">
                {choices
                  .map((item, i) => ({
                    item,
                    id: `${i + 1} · ${item.method} :${item.port}${item.path}`
                  }))
                  .map(({ item, id }) => (
                    <Button
                      key={id}
                      size="sm"
                      variant="ghost"
                      className="w-full justify-start"
                      onClick={() => onLoad(item)}
                    >
                      <span className="truncate">{id}</span>
                    </Button>
                  ))}
              </div>
            )}
          </>
        )}
        {draft && (
          <pre className="scrollbar-sleek max-h-52 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-all select-text">
            {formatRequest(draft)}
          </pre>
        )}
        {error && (
          <p role="alert" className="text-xs break-all text-destructive">
            {error}
          </p>
        )}
        <Button
          size="sm"
          disabled={busy || !validHttpFile(name)}
          onClick={() => void perform(name)}
        >
          {draft ? t('springHttp.create', 'Create file') : t('springHttp.fill', 'Load into editor')}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

import { useEffect, useState } from 'react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { javaUsageDeclarations } from '@/lib/editor/navigation/java-usage-declarations'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaLibrarySource } from '../../../../../shared/java-navigation/java-navigation-contract'

export default function JavaLibraryViewer({
  source,
  close
}: {
  source: JavaLibrarySource
  close: () => void
}) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const t = useTranslate()
  useEffect(() => {
    if (!container) {
      return
    }
    const view = monaco.editor.create(container, {
      language: 'java',
      value: source.text,
      readOnly: true,
      domReadOnly: true,
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false
    })
    let disposed = false
    const reveal = (line: number, column: number) => {
      if (disposed) {
        return
      }
      view.setPosition({ lineNumber: line, column })
      const word = view.getModel()?.getWordAtPosition({ lineNumber: line, column })
      if (word && word.startColumn === column) {
        view.setSelection({
          startLineNumber: line,
          startColumn: column,
          endLineNumber: line,
          endColumn: word.endColumn
        })
      }
      view.revealPositionInCenter({ lineNumber: line, column })
    }
    const model = view.getModel()
    if (source.methodHint && model) {
      // Some class files have no source range. Don't guess between overloads.
      void javaUsageDeclarations(model)
        .then((declarations) => {
          const matches = declarations.filter(
            (d) => d.name === source.methodHint && (d.kind === 'method' || d.kind === 'constructor')
          )
          const target = matches.length === 1 ? matches[0] : source
          reveal(target.line, target.column)
        })
        .catch(() => reveal(source.line, source.column))
    } else {
      reveal(source.line, source.column)
    }
    return () => {
      disposed = true
      view.dispose()
    }
  }, [source, container])
  useEffect(() => {
    function back(e: KeyboardEvent) {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      }
    }
    window.addEventListener('keydown', back, true)
    return () => window.removeEventListener('keydown', back, true)
  }, [close])
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent className="flex h-[82vh] w-[86vw] max-w-6xl flex-col gap-2 overflow-hidden p-0 sm:max-w-6xl">
        <div className="border-b px-5 py-3">
          <DialogTitle className="flex items-center gap-2 text-sm">
            <FileTypeIcon filePath={source.name} className="size-4 shrink-0" />
            {source.name}
            <span className="rounded bg-muted px-1.5 text-xs font-normal text-muted-foreground">
              {source.generated
                ? t('javaRun.tools.decompiled', 'Decompiled · Read-only')
                : t('javaRun.tools.sourceReadOnly', 'Library source · Read-only')}
            </span>
          </DialogTitle>
          <DialogDescription className="truncate pr-8 pt-1 font-mono text-xs">
            {source.origin}
          </DialogDescription>
        </div>
        <div ref={setContainer} className="min-h-0 flex-1" data-java-library={source.name} />
      </DialogContent>
    </Dialog>
  )
}

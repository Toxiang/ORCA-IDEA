import React from 'react'
import type { editor, IRange } from 'monaco-editor'
import { Copy, ExternalLink } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/store/index'
import { getRuntimeGitRemoteFileUrl } from '@/runtime/source-control/git/runtime-git-working-tree-client'
import { formatPathLineReference } from '../contextual-copy/line-copy-path'
import { formatClipboardFilePath } from '@/lib/clipboard/clipboard-file-path'
import { getOpenFileRevealOwner } from '@/lib/files/os-open/reveal-in-file-manager'
import { useTranslate } from '@/i18n/use-translate'
import { getRemoteUrlLineRange } from '../contextual-copy/selection-copy'
import { resolveRemoteFileUrlTarget } from './remote-file-url-target'
import { MonacoGutterActions } from './MonacoGutterActions'

type MonacoGutterContextMenuProps = {
  editor?: editor.IStandaloneCodeEditor | null
  canBlame?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onRestoreFocus: () => void
  point: { x: number; y: number }
  line: number
  selection: IRange | null
  fileId: string
  filePath: string
  relativePath: string
  worktreeId?: string
}

export function MonacoGutterContextMenu({
  editor,
  canBlame,
  open,
  onOpenChange,
  onRestoreFocus,
  point,
  line,
  selection,
  fileId,
  filePath,
  relativePath,
  worktreeId
}: MonacoGutterContextMenuProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none fixed size-px opacity-0"
          style={{ left: point.x, top: point.y }}
          // Radix refocuses the trigger after Escape or an item, not after outside clicks; hand that focus to the editor.
          onFocus={onRestoreFocus}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent data-editor-gutter-menu="" sideOffset={0} align="start">
        {open && editor && (
          <MonacoGutterActions editor={editor} line={line} canBlame={!!canBlame} />
        )}
        <DropdownMenuItem
          onSelect={() => {
            const state = useAppStore.getState()
            const file = state.openFiles.find((openFile) => openFile.id === fileId)
            const owner = file ? getOpenFileRevealOwner(state, file) : 'unresolved'
            void window.api.ui.writeClipboardText(
              formatPathLineReference(formatClipboardFilePath(filePath, owner), line)
            )
          }}
        >
          <Copy />
          {t('auto.components.editor.MonacoGutterContextMenu.4eaa991bde', 'Copy Path to Line')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            window.api.ui.writeClipboardText(formatPathLineReference(relativePath, line))
          }
        >
          <Copy />
          {t('auto.components.editor.MonacoGutterContextMenu.2e0b1cdc05', 'Copy Rel. Path to Line')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            const state = useAppStore.getState()
            // Conflict overview editors may carry a synthetic id; fall back only within this owner.
            const activeFile =
              state.openFiles.find((file) => file.id === fileId) ??
              (worktreeId
                ? state.openFiles.find(
                    (file) => file.filePath === filePath && file.worktreeId === worktreeId
                  )
                : undefined)
            if (!activeFile) {
              return
            }
            const resolved = resolveRemoteFileUrlTarget(state, activeFile, relativePath)
            if (!resolved) {
              return
            }
            const url = await getRuntimeGitRemoteFileUrl(resolved.git, {
              relativePath: resolved.relativePath,
              ...getRemoteUrlLineRange(line, selection)
            })
            if (url) {
              window.api.ui.writeClipboardText(url)
            }
          }}
        >
          <ExternalLink />
          {t('auto.components.editor.MonacoGutterContextMenu.7b57b1b468', 'Copy Remote URL')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

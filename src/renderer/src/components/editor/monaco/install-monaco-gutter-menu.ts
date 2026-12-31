import type { RefObject } from 'react'
import type { Monaco } from '@monaco-editor/react'
import type { editor, IDisposable } from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { canUseChangesModeForFile } from '../view-mode/editor-panel-file-mode'
import { resolveGitBlameTarget } from '../blame/git-blame-target'
import type { MonacoEditorMountParams } from './monaco-editor-mount-params'
import { installModelBookmarks } from './monaco-model-bookmarks'

export function installMonacoGutterMenu({
  editorInstance,
  monaco,
  passiveMirror,
  fileIdRef,
  gutterMenu
}: {
  editorInstance: editor.IStandaloneCodeEditor
  monaco: Monaco
  passiveMirror: boolean
  fileIdRef: RefObject<string>
  gutterMenu: MonacoEditorMountParams['gutterMenu']
}): IDisposable {
  const model = editorInstance.getModel()
  if (model && !passiveMirror) {
    installModelBookmarks(model, monaco)
  }
  const { MouseTargetType } = monaco.editor
  return editorInstance.onContextMenu(({ event, target }) => {
    const line = target.position?.lineNumber
    if (
      !line ||
      (target.type !== MouseTargetType.GUTTER_LINE_NUMBERS &&
        target.type !== MouseTargetType.GUTTER_GLYPH_MARGIN &&
        target.type !== MouseTargetType.GUTTER_LINE_DECORATIONS)
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const state = useAppStore.getState()
    const file = state.openFiles.find((item) => item.id === fileIdRef.current)
    const canBlame =
      !passiveMirror &&
      !!file &&
      canUseChangesModeForFile(file) &&
      !!resolveGitBlameTarget(state, file)
    gutterMenu.setGutterMenuSelection(editorInstance.getSelection())
    gutterMenu.setGutterMenuLine(line)
    gutterMenu.setGutterMenuPoint({ x: event.posx, y: event.posy, canBlame })
    gutterMenu.setGutterMenuOpen(true)
  })
}

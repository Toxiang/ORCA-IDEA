import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import type { editor } from 'monaco-editor'
import { KeyCode, KeyMod } from 'monaco-editor'
import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { translate } from '@/i18n/i18n'
import { getModelText } from '../model-lifetime/buffer-text/monaco-model-file-text'
import { getMonacoCodebaseSearchQuery } from './monaco-codebase-search'
import { formatSelectionReference } from '../contextual-copy/selection-copy'
import { openAddToChatMenuAt } from '../../native-chat/selection-quotes/add-to-chat-point-menu'
import { openJavaCallHierarchy } from '@/lib/editor/navigation/java-call-hierarchy-store'
import {
  startJavaClickDefinitionNavigation,
  startJavaImplementationNavigation,
  startJavaUsagesNavigation
} from '@/lib/editor/navigation/java-click-navigation-controller'
import { formatNativeChatQuote } from '../../../../../shared/native-chat/input/quotes/native-chat-quote-selection'
import { getDiffCommentPopoverLeft } from '../../diff-comments/diff-comment-popover-position'
import {
  installEditorAddReviewNoteShortcut,
  installEditorSaveShortcut,
  installMonacoEditorFindShortcut,
  installMonacoEditorHistoryBindings
} from '../commands/editor-shortcuts'
import {
  getMonacoMarkdownSelectionAnnotationTarget,
  type MonacoMarkdownSelectionAnnotationTarget
} from '../markdown-source-tools/monaco/monaco-markdown-selection-annotation'
import { handleMonacoLargeTextPaste, MONACO_PASTE_MAX_BYTES } from './monaco-large-text-paste'
import type { MarkdownCommentPopoverState } from '../markdown-source-tools/monaco/use-monaco-markdown-annotations'
import type { MonacoEditorPropsRef } from './monaco-editor-mount-params'
import { installMonacoJavaClickNavigation } from './monaco-java-click-navigation'
import { mirrorJavaNavigationFocus } from './java-navigation-focus'
import { installJavaCodeVision } from './java-code-vision'

type MonacoEditorInputBindingsParams = {
  editorInstance: editor.IStandaloneCodeEditor
  worktreeId: string | undefined
  passiveMirror?: boolean
  editorContainerRef: MutableRefObject<HTMLDivElement | null>
  propsRef: MonacoEditorPropsRef
  readOnlyRef: MutableRefObject<boolean>
  commentPopoverRef: MutableRefObject<MarkdownCommentPopoverState | null>
  shouldShowMarkdownAnnotationsRef: MutableRefObject<boolean>
  setCommentPopover: Dispatch<SetStateAction<MarkdownCommentPopoverState | null>>
  setSelectionAnnotationTarget: Dispatch<
    SetStateAction<MonacoMarkdownSelectionAnnotationTarget | null>
  >
}

// Share teardown so editor disposal preserves shortcut and paste cleanup order.
export function installMonacoEditorInputBindings(params: MonacoEditorInputBindingsParams): {
  disposeInputBindings: () => void
} {
  const {
    editorInstance,
    worktreeId,
    passiveMirror = false,
    editorContainerRef,
    propsRef,
    readOnlyRef,
    commentPopoverRef,
    shouldShowMarkdownAnnotationsRef,
    setCommentPopover,
    setSelectionAnnotationTarget
  } = params

  const editorDomNode = editorInstance.getContainerDomNode()
  const pasteCaptureNode = editorContainerRef.current ?? editorDomNode
  const cleanupSaveShortcut = installEditorSaveShortcut(editorDomNode, () => {
    const model = editorInstance.getModel()
    if (model) {
      propsRef.current.onSave(getModelText(model))
    }
  })
  const cleanupFindShortcut = installMonacoEditorFindShortcut(editorInstance)
  const cleanupHistoryBindings = passiveMirror
    ? () => {}
    : installMonacoEditorHistoryBindings(editorInstance)
  const releaseJavaFocus = passiveMirror ? undefined : mirrorJavaNavigationFocus(editorInstance)
  const releaseCodeVision = passiveMirror ? undefined : installJavaCodeVision(editorInstance)
  const cleanupJavaClickNavigation = passiveMirror
    ? () => {}
    : installMonacoJavaClickNavigation({ editorInstance, captureNode: pasteCaptureNode })
  const cleanupAddReviewNoteShortcut = installEditorAddReviewNoteShortcut(editorDomNode, () => {
    // Preserve open drafts during same-tick chords before the composer guard mounts.
    if (commentPopoverRef.current) {
      return true
    }
    if (!shouldShowMarkdownAnnotationsRef.current) {
      return false
    }
    // Read the live selection because the rendered annotation target lags by one render.
    const target = getMonacoMarkdownSelectionAnnotationTarget(
      editorInstance,
      editorInstance.getSelection(),
      getDiffCommentPopoverLeft(editorInstance, editorContainerRef.current) ?? undefined
    )
    if (!target) {
      return false
    }
    commentPopoverRef.current = target
    setCommentPopover(target)
    setSelectionAnnotationTarget(null)
    return true
  })
  const searchInFilesAction = editorInstance.addAction({
    id: 'orca.searchInFiles',
    label: translate('auto.components.editor.MonacoEditor.fd68ae03b3', 'Search in Files'),
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 2,
    run: () => {
      if (!worktreeId) {
        return
      }
      const query = getMonacoCodebaseSearchQuery(
        editorInstance.getModel(),
        editorInstance.getSelection(),
        editorInstance.getPosition()
      )
      if (!query) {
        return
      }
      const state = useAppStore.getState()
      state.showLeftProjectSearch({ query })
    }
  })
  const addToChatAction = editorInstance.addAction({
    id: 'orca.addSelectionToChat',
    label: translate('components.native-chat.addSelectionToChat', 'Add to chat'),
    precondition: 'editorHasSelection',
    contextMenuGroupId: '9_cutcopypaste',
    contextMenuOrder: 5,
    run: () => {
      const model = editorInstance.getModel()
      // Every cursor's range, in document order, so a multi-cursor or column selection keeps them all.
      const selections = (editorInstance.getSelections() ?? [])
        .filter((selection) => !selection.isEmpty())
        .sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn)
      const last = selections.at(-1)
      if (!worktreeId || !model || !last) {
        return
      }
      const reference = selections
        .map((selection) =>
          formatSelectionReference({
            relativePath: propsRef.current.relativePath,
            language: propsRef.current.language,
            selection,
            selectedText: model.getValueInRange(selection)
          })
        )
        .join('\n\n')
      // The target list opens under the end of the last range, where the user's eye already is.
      const visible = editorInstance.getScrolledVisiblePosition(last.getEndPosition())
      const box = editorDomNode.getBoundingClientRect()
      openAddToChatMenuAt({
        worktreeId,
        quote: formatNativeChatQuote(reference),
        launchSource: 'native_chat',
        x: box.left + (visible?.left ?? 0),
        y: box.top + (visible ? visible.top + visible.height : 0)
      })
    }
  })
  const javaCallHierarchyAction = editorInstance.addAction({
    id: 'orca.javaCallHierarchy',
    label: translate('components.javaCallHierarchy.command', '调用层级'),
    precondition: "editorLangId == 'java'",
    keybindings: [KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyH],
    keybindingContext: 'editorTextFocus',
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 1.6,
    run: () => {
      const model = editorInstance.getModel()
      const position = editorInstance.getPosition()
      if (!model || !position || model.getLanguageId() !== 'java') {
        return
      }
      openJavaCallHierarchy({ model, position })
    }
  })
  const javaTypeDefinitionAction = editorInstance.addAction({
    id: 'orca.javaTypeDefinition',
    label: translate('components.javaNavigation.goToTypeDefinition', '转到类型定义'),
    precondition: "editorLangId == 'java' && editorHasTypeDefinitionProvider",
    keybindings: [KeyMod.Alt | KeyCode.F6],
    keybindingContext: 'editorTextFocus',
    run: () => {
      editorInstance.trigger('orca.javaTypeDefinition', 'editor.action.goToTypeDefinition', null)
    }
  })
  const javaFindUsagesAction = editorInstance.addAction({
    id: 'orca.javaFindUsages',
    label: translate('components.javaNavigation.findUsages', '查找 Java 用法'),
    precondition: "editorLangId == 'java'",
    keybindings: [KeyMod.Alt | KeyCode.F7, KeyMod.Shift | KeyCode.F12],
    keybindingContext: 'editorTextFocus',
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 1.55,
    run: () => {
      const model = editorInstance.getModel()
      const position = editorInstance.getPosition()
      if (!model || !position || model.getLanguageId() !== 'java') {
        return
      }
      startJavaUsagesNavigation({ editor: editorInstance, model, position })
    }
  })
  const javaGoToDeclarationAction = editorInstance.addAction({
    id: 'orca.javaGoToDeclaration',
    label: translate('components.javaNavigation.goToDeclaration', '转到声明或用法'),
    precondition: "editorLangId == 'java'",
    keybindings: [KeyMod.CtrlCmd | KeyCode.KeyB, KeyCode.F12],
    keybindingContext: 'editorTextFocus',
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 1.45,
    run: () => {
      const model = editorInstance.getModel()
      const position = editorInstance.getPosition()
      if (!model || !position || model.getLanguageId() !== 'java') {
        return
      }
      startJavaClickDefinitionNavigation({ editor: editorInstance, model, position })
    }
  })
  const javaGoToImplementationAction = editorInstance.addAction({
    id: 'orca.javaGoToImplementation',
    label: translate('components.javaNavigation.goToImplementation', '转到实现'),
    precondition: "editorLangId == 'java'",
    keybindings: [KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyB],
    keybindingContext: 'editorTextFocus',
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 1.5,
    run: () => {
      const model = editorInstance.getModel()
      const position = editorInstance.getPosition()
      if (!model || !position || model.getLanguageId() !== 'java') {
        return
      }
      startJavaImplementationNavigation({ editor: editorInstance, model, position })
    }
  })
  const onLargeTextPaste = (event: ClipboardEvent): void => {
    if (!event.composedPath().includes(editorDomNode)) {
      return
    }
    // Why: chunking re-serializes the document per chunk via @monaco-editor/react's onChange, so only enforce the cap.
    handleMonacoLargeTextPaste(editorInstance, event, {
      readOnly: readOnlyRef.current,
      directMaxBytes: MONACO_PASTE_MAX_BYTES,
      onPasteResult: (result) => {
        if (result.status === 'rejected' && result.reason === 'too-large') {
          toast.error(
            translate(
              'auto.components.editor.MonacoEditor.largePasteTooLarge',
              'Paste is too large.'
            )
          )
        }
      }
    })
  }
  pasteCaptureNode.addEventListener('paste', onLargeTextPaste, { capture: true })

  return {
    disposeInputBindings: () => {
      cleanupSaveShortcut()
      cleanupFindShortcut()
      cleanupHistoryBindings()
      cleanupJavaClickNavigation()
      releaseJavaFocus?.()
      releaseCodeVision?.()
      cleanupAddReviewNoteShortcut()
      pasteCaptureNode.removeEventListener('paste', onLargeTextPaste, { capture: true })
      searchInFilesAction.dispose()
      addToChatAction.dispose()
      javaCallHierarchyAction.dispose()
      javaGoToDeclarationAction.dispose()
      javaGoToImplementationAction.dispose()
      javaTypeDefinitionAction.dispose()
      javaFindUsagesAction.dispose()
    }
  }
}

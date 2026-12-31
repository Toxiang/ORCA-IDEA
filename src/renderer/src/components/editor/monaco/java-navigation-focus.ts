import type { editor } from 'monaco-editor'
import { resolveModelNavContext } from '@/lib/editor/navigation/monaco-navigation-context'

let owner: editor.IStandaloneCodeEditor | undefined

export function mirrorJavaNavigationFocus(instance: editor.IStandaloneCodeEditor) {
  const container = instance.getContainerDomNode()
  const release = () => {
    delete container.dataset.javaNavigationFocused
    if (owner === instance) {
      owner = undefined
      window.api?.ui.setJavaEditorFocused?.(false)
    }
  }
  const update = () => {
    const model = instance.getModel()
    if (
      !instance.hasTextFocus() ||
      model?.getLanguageId() !== 'java' ||
      resolveModelNavContext(model)?.mode === 'diff'
    ) {
      release()
      return
    }
    if (owner !== instance) {
      owner = instance
      container.dataset.javaNavigationFocused = ''
      window.api?.ui.setJavaEditorFocused?.(true)
    }
  }
  const subscriptions = [
    instance.onDidFocusEditorText(update),
    instance.onDidBlurEditorText(release),
    instance.onDidChangeModel(update),
    instance.onDidChangeModelLanguage(update)
  ]
  update()
  return () => {
    for (const subscription of subscriptions) {
      subscription.dispose()
    }
    release()
  }
}

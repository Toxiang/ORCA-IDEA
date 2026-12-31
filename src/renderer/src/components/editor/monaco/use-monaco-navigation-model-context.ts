import { useEffect } from 'react'
import { bindMapper } from '@/lib/mybatis/bind-mapper'
import { bindJavaBreakpoints } from '@/lib/editor/navigation/java-breakpoints'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { trackJavaDiagnostics } from '@/lib/editor/navigation/java-language-features'
import type { editor } from 'monaco-editor'
import { registerNavigationModelContext } from '@/lib/editor/navigation/monaco-code-navigation'
import { activateJavaNavigationForModel } from '@/lib/editor/navigation/java-semantic-navigation'
import { registerActiveMonacoEditor } from '@/lib/editor/navigation/active-monaco-editor'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** Keeps Monaco go-to-definition / navigation context bound to the mounted editor's active model. */
export function useMonacoNavigationModelContext(params: {
  fileId: string
  mountedEditor: editor.IStandaloneCodeEditor | null
  modelUri: string
  worktreeId: string | undefined
  filePath: string
  relativePath: string
}): void {
  const { fileId, mountedEditor, modelUri, worktreeId, filePath, relativePath } = params
  const activeFileId = useAppStoreKey('activeFileId', (id) => id)
  const active = activeFileId === fileId
  useEffect(() => {
    if (!mountedEditor || !worktreeId) {
      return
    }
    const registerCurrent = (): (() => void) => {
      const model = mountedEditor.getModel()
      return model
        ? registerNavigationModelContext(model.uri.toString(), {
            worktreeId,
            filePath,
            relativePath
          })
        : () => {}
    }
    let unregister = registerCurrent()
    const modelSub = mountedEditor.onDidChangeModel(() => {
      unregister()
      unregister = registerCurrent()
    })
    return () => {
      modelSub.dispose()
      unregister()
    }
  }, [mountedEditor, modelUri, worktreeId, filePath, relativePath])

  useEffect(() => {
    if (!mountedEditor || !worktreeId || !active) {
      return
    }
    const model = mountedEditor.getModel()
    if (!model) {
      return
    }
    const releaseMapper = bindMapper(monaco, mountedEditor, model)
    const deactivate = activateJavaNavigationForModel(model)
    const stopDiagnostics = trackJavaDiagnostics(monaco, model)
    const releaseBreakpoints = bindJavaBreakpoints(monaco, mountedEditor, model)
    return () => {
      releaseMapper()
      releaseBreakpoints()
      stopDiagnostics()
      deactivate()
    }
  }, [mountedEditor, modelUri, worktreeId, filePath, relativePath, fileId, active])

  useEffect(() => {
    if (!mountedEditor || !active) {
      return
    }
    return registerActiveMonacoEditor(mountedEditor)
  }, [mountedEditor, active, modelUri])
}

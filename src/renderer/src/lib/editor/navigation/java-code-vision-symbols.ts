import type { editor, IPosition } from 'monaco-editor'
import { javaUsageDeclarations, type JavaUsageDeclaration } from './java-usage-declarations'

const symbols = new WeakMap<
  editor.ITextModel,
  {
    version: number
    pending: Promise<JavaUsageDeclaration[]>
    declarations?: JavaUsageDeclaration[]
  }
>()

export function loadUsageDeclarations(model: editor.ITextModel) {
  const version = model.getVersionId()
  const cached = symbols.get(model)
  if (cached?.version === version) {
    return cached.pending
  }
  const pending: Promise<JavaUsageDeclaration[]> = javaUsageDeclarations(model)
    .then((declarations) => {
      if (model.isDisposed() || model.getVersionId() !== version) {
        return []
      }
      symbols.set(model, { version, pending, declarations })
      return declarations
    })
    .catch(() => {
      if (symbols.get(model)?.version === version) {
        symbols.delete(model)
      }
      return []
    })
  symbols.set(model, { version, pending })
  return pending
}

export function usageDeclarationAt(model: editor.ITextModel, position: IPosition) {
  const cached = symbols.get(model)
  if (cached?.version !== model.getVersionId()) {
    return undefined
  }
  return cached.declarations?.find(
    (d) =>
      d.line === position.lineNumber &&
      d.column <= position.column &&
      position.column <= d.column + d.name.length
  )
}

import type * as Monaco from 'monaco-editor'
import { findJavaUsageDeclarationsInText } from './navigation-worker-client'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'

export type JavaUsageDeclaration = {
  name: string
  line: number
  column: number
  kind: 'class' | 'interface' | 'enum' | 'record' | 'method' | 'field' | 'constant' | 'constructor'
  owner: string
}

export async function javaUsageDeclarations(
  model: Monaco.editor.ITextModel
): Promise<JavaUsageDeclaration[]> {
  if (model.isDisposed() || model.getValueLength() > MAX_PARSE_BYTES) {
    return []
  }
  const sourceText = model.getValue()
  if (!sourceText.trim()) {
    return []
  }
  const declarations = await findJavaUsageDeclarationsInText(sourceText)
  return model.isDisposed() ? [] : declarations
}

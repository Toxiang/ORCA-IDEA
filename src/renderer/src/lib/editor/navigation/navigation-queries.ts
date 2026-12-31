import { scanSameFileDefinitions } from './same-file-definition-scan'
import { readModuleExports } from './ecmascript-module-exports'
import {
  collectDocumentHighlightsForSymbol,
  findDocumentHighlightAtPosition,
  findLinkedJsxTagRangesInText
} from './ast-editor-queries'
import {
  findAllDefinitionsInText,
  findIdentifierOccurrencesInText,
  isIdentifierAtPosition
} from './tree-sitter-document-queries'
import { findDefinitionsInText } from './tree-sitter-runtime'
import { findJavaUsageDeclarationsInText } from './java-usage-queries'

export const queries = {
  scanSameFileDefinitions,
  collectDocumentHighlightsForSymbol,
  findDocumentHighlightAtPosition,
  findLinkedJsxTagRangesInText,
  findAllDefinitionsInText,
  findIdentifierOccurrencesInText,
  isIdentifierAtPosition,
  findDefinitionsInText,
  findJavaUsageDeclarationsInText,
  readModuleExports
}

export type QueryName = keyof typeof queries
export type NavigationRequest = {
  id: number
  name: QueryName
  args: Parameters<(typeof queries)[QueryName]>
}

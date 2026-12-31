import type * as Monaco from 'monaco-editor'
import { javaCompletion } from './java-language-features'
import { areSameFilePaths } from './definition-candidate-ranking'
import {
  resolveGrammarForFile,
  SUPPORTED_NAVIGATION_MONACO_LANGUAGES
} from './language-grammar-registry'
import { buildNavigationTargetUri } from './monaco-navigation-context'
import { hydrateCrossFilePreviewModels } from './monaco-navigation-preview-models'
import type { DefinitionSearchHost } from './symbol-definition-resolver'
import { registerNavigationHover } from './monaco-navigation-hover'
import { resolveSymbolReferences } from './symbol-references-resolver'
import { isIdentifierAtPosition } from './navigation-worker-client'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import { registerDocumentSymbolProvider } from './monaco-document-symbol-provider'
import {
  buildSemanticLocationLinks,
  originSelectionRangeForPosition,
  queryJavaSemanticNavigation,
  reportJavaSemanticOutcome,
  reportJavaSemanticUnavailable
} from './java-semantic-navigation'

export type ResolvedEditorNavContext = {
  worktreeId: string
  worktreePath: string
  filePath: string
  relativePath: string
  runtimeEnvironmentId: string | null
  mode?: 'edit' | 'diff'
  diffSide?: 'original' | 'modified'
  localHost: boolean
  host: DefinitionSearchHost
  readCache: Map<string, string>
}

export type RegisterExtraProvidersDeps = {
  resolveModelNavContext: (model: Monaco.editor.ITextModel) => ResolvedEditorNavContext | null
  rememberCrossFileTarget: (
    uriKey: string,
    target: {
      filePath: string
      relativePath: string
      worktreeId: string
      runtimeEnvironmentId: string | null
      line: number
      column: number
      matchLength: number
    },
    options?: { keepExisting?: boolean }
  ) => void
}

export const STANDALONE_FILE_HOST: DefinitionSearchHost = {
  searchFiles: async () => ({ files: [], totalMatches: 0, truncated: false }),
  readFile: async () => null,
  pathsExist: async (paths) => paths.map(() => false)
}

/** Registers DocumentSymbol (`Cmd+Shift+O`), non-Java Reference, Java TypeDefinition, and Hover providers. */
export function registerExtraNavigationProviders(
  monaco: typeof Monaco,
  deps: RegisterExtraProvidersDeps
): Monaco.IDisposable[] {
  const languages = [...SUPPORTED_NAVIGATION_MONACO_LANGUAGES]
  const nonJavaLanguages = languages.filter((language) => language !== 'java')

  const docSymbolDisposable = registerDocumentSymbolProvider(monaco)

  const referenceDisposable = monaco.languages.registerReferenceProvider(nonJavaLanguages, {
    async provideReferences(model, position, context, token) {
      if (token.isCancellationRequested || model.getValueLength() > MAX_PARSE_BYTES) {
        return null
      }
      const word = model.getWordAtPosition(position)
      if (!word?.word) {
        return null
      }
      const ctx = deps.resolveModelNavContext(model)
      const filePath = ctx?.filePath ?? model.uri.path
      const relativePath = ctx?.relativePath ?? model.uri.path
      const languageId = model.getLanguageId()
      const grammar = resolveGrammarForFile(relativePath || filePath, languageId)
      if (!grammar) {
        return null
      }
      const sourceText = model.getValue()
      const isIdent = await isIdentifierAtPosition(
        grammar.id,
        sourceText,
        position.lineNumber,
        position.column
      )
      if (!isIdent || token.isCancellationRequested) {
        return null
      }
      const controller = new AbortController()
      const cancelSub = token.onCancellationRequested(() => controller.abort())
      try {
        const hits = await resolveSymbolReferences(
          {
            worktreePath: ctx?.worktreePath ?? '',
            filePath,
            relativePath,
            languageId,
            sourceText,
            symbolName: word.word,
            includeDeclaration: context.includeDeclaration,
            signal: controller.signal
          },
          ctx?.host ?? STANDALONE_FILE_HOST
        )
        if (token.isCancellationRequested || hits.length === 0) {
          return null
        }

        const crossFilePreviewTargets: {
          filePath: string
          relativePath: string
          uri: Monaco.Uri
        }[] = []
        const locations: Monaco.languages.Location[] = hits.map((hit) => {
          const isSameFile =
            areSameFilePaths(hit.filePath, filePath, ctx?.worktreePath) ||
            areSameFilePaths(hit.relativePath, relativePath, ctx?.worktreePath)
          const targetUri =
            isSameFile || !ctx
              ? model.uri
              : buildNavigationTargetUri(
                  monaco,
                  hit.filePath,
                  ctx.worktreePath,
                  ctx.worktreeId,
                  ctx.runtimeEnvironmentId
                )
          if (!isSameFile && ctx) {
            deps.rememberCrossFileTarget(
              targetUri.toString(),
              {
                filePath: hit.filePath,
                relativePath: hit.relativePath,
                worktreeId: ctx.worktreeId,
                runtimeEnvironmentId: ctx.runtimeEnvironmentId,
                line: hit.line,
                column: hit.column,
                matchLength: Math.max(0, hit.endColumn - hit.column)
              },
              { keepExisting: true }
            )
            crossFilePreviewTargets.push({
              filePath: hit.filePath,
              relativePath: hit.relativePath,
              uri: targetUri
            })
          }
          return {
            uri: targetUri,
            range: {
              startLineNumber: hit.line,
              startColumn: hit.column,
              endLineNumber: hit.endLine,
              endColumn: hit.endColumn
            }
          }
        })

        if (crossFilePreviewTargets.length > 0 && ctx) {
          await hydrateCrossFilePreviewModels(
            monaco,
            crossFilePreviewTargets,
            ctx.readCache,
            ctx.host.readFile,
            () => token.isCancellationRequested
          )
        }
        return token.isCancellationRequested ? null : locations
      } finally {
        cancelSub.dispose()
      }
    }
  })

  const typeDefinitionDisposable = monaco.languages.registerTypeDefinitionProvider('java', {
    async provideTypeDefinition(model, position, token) {
      const outcome = await queryJavaSemanticNavigation({
        model,
        position,
        token,
        kind: 'typeDefinition'
      })
      if (outcome.mode === 'fallback') {
        reportJavaSemanticUnavailable(outcome, 'typeDefinition')
      }
      if (outcome.mode !== 'semantic') {
        return null
      }
      const links = await buildSemanticLocationLinks(
        monaco,
        model,
        outcome.ctx,
        outcome.targets,
        originSelectionRangeForPosition(model, position),
        token
      )
      if (links) {
        reportJavaSemanticOutcome(outcome, 'typeDefinition')
      }
      return links
    }
  })

  return [
    javaCompletion(monaco),
    docSymbolDisposable,
    referenceDisposable,
    typeDefinitionDisposable,
    registerNavigationHover(monaco, deps, STANDALONE_FILE_HOST)
  ]
}

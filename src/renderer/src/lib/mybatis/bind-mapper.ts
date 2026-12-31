import type * as Monaco from 'monaco-editor'
import { toast } from 'sonner'
import { translate as t } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import { databaseSession } from '@/components/database/database-session'
import { javaWorkspace } from '@/lib/java-workspace/workspace-state'
import {
  resolveModelNavContext,
  buildNavigationTargetUri,
  rememberCrossFileTarget
} from '@/lib/editor/navigation/monaco-navigation-context'
import { lookup } from './mapper-lookup'
import { javaSql, selectedRead } from './java-sql'
import { openCrossFileDefinition } from '@/lib/editor/navigation/monaco-cross-file-opener'
import { MAX_PARSE_BYTES } from '@/lib/editor/navigation/tree-sitter-runtime'

import { javaMapper, xmlMapper, sqlAt, type Mapper } from './mapper'
import { highlight } from './sql-highlight'
import { mapperCompletions, schemaTarget } from './mapper-schema'
import './mapper.css'

export function bindMapper(
  monaco: typeof Monaco,
  editor: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel
): () => void {
  const language = model.getLanguageId()
  if (language !== 'java' && language !== 'xml') {
    return () => {}
  }
  const ctx = resolveModelNavContext(model)
  if (!ctx?.localHost || ctx.mode === 'diff' || ctx.runtimeEnvironmentId !== null) {
    return () => {}
  }
  const xml = language === 'xml'
  const java = javaWorkspace(ctx.worktreeId, ctx.worktreePath)
  const api = window.api.database
  const db = () =>
    api &&
    databaseSession(api, {
      worktreeId: ctx.worktreeId,
      projectRoot: ctx.worktreePath
    })
  const marks = editor.createDecorationsCollection()
  let mapper: Mapper | undefined
  let statements: Mapper | undefined
  let version = -1
  let timer: ReturnType<typeof setTimeout> | undefined
  let search: AbortController | undefined
  const actions: Monaco.IDisposable[] = []
  const current = () => {
    if (
      model.isDisposed() ||
      editor.getModel() !== model ||
      java.read().config.mode !== 'java' ||
      model.getValueLength() > MAX_PARSE_BYTES
    ) {
      return
    }
    if (version !== model.getVersionId()) {
      version = model.getVersionId()
      const text = model.getValue()
      mapper = xml ? xmlMapper(text) : javaMapper(text)
      statements = xml ? mapper : javaSql(text)
    }
    return mapper ?? statements
  }
  const find = async (
    position: Monaco.IPosition,
    explicit: boolean,
    token?: Monaco.CancellationToken
  ) => {
    const parsed = current()
    if (!parsed || !mapper) {
      return
    }
    const offset = model.getOffsetAt(position)
    const entry = parsed.methods.find((m) => offset >= m.start && offset < m.end)
    const length = xml ? parsed.namespace.length : (parsed.namespace.split('.').at(-1)?.length ?? 0)
    if (
      !explicit &&
      (entry
        ? offset < entry.offset || offset > entry.offset + entry.name.length
        : offset < parsed.offset || offset > parsed.offset + length)
    ) {
      return
    }
    search?.abort()
    const controller = new AbortController()
    search = controller
    const sub = token?.onCancellationRequested(() => controller.abort())
    try {
      const result = await lookup(
        ctx,
        parsed,
        xml,
        entry?.name,
        controller.signal,
        MAX_PARSE_BYTES
      ).catch(() => undefined)
      if (controller.signal.aborted || current() !== parsed) {
        return
      }
      if (!result && explicit) {
        toast.info(
          t('database.mapperMissing', 'No matching Mapper declaration found in this workspace.')
        )
      }
      return result
    } finally {
      sub?.dispose()
    }
  }
  function showDatabase() {
    appStoreActions.openProjectTool('database')
  }
  let registered = ''
  const refresh = () => {
    const parsed = current()
    if (parsed && statements) {
      marks.set(highlight(monaco, model, statements))
    } else {
      marks.clear()
    }
    const next = parsed ? JSON.stringify([!!mapper, !!statements]) : ''
    if (next === registered) {
      return
    }
    registered = next
    for (const action of actions.splice(0)) {
      action.dispose()
    }
    if (!parsed) {
      return
    }
    if (mapper) {
      actions.push(
        editor.addAction({
          id: 'orca.mybatis.switchMapper',
          label: xml
            ? t('database.toJava', 'MyBatis: Go to Mapper interface')
            : t('database.toXml', 'MyBatis: Go to Mapper XML'),
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 1.45,
          run: async () => {
            const position = editor.getPosition()
            if (!position) {
              return
            }
            const target = await find(position, true)
            if (target) {
              openCrossFileDefinition(editor, target)
            }
          }
        })
      )
    }
    if (statements) {
      actions.push(
        editor.addAction({
          id: 'orca.mybatis.source',
          label: t('database.chooseSqlSource', 'SQL: Choose data source'),
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 1.47,
          run: () => {
            db()?.chooseSource()
            showDatabase()
          }
        }),
        editor.addAction({
          id: 'orca.mybatis.toConsole',
          label: t('database.toConsole', 'SQL: Send selected SELECT to console'),
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 1.48,
          run: () => {
            const selection = editor.getSelection()
            const text =
              selection &&
              current() &&
              statements &&
              selectedRead(
                statements,
                model.getOffsetAt(selection.getStartPosition()),
                model.getOffsetAt(selection.getEndPosition())
              )
            if (!text) {
              toast.info(
                t('database.selectRead', 'Select one read-only SELECT inside a SQL statement.')
              )
              return
            }
            const session = db()
            if (!session) {
              return
            }
            session.offerSql(text)
            showDatabase()
          }
        })
      )
      actions.push(
        editor.addAction({
          id: 'orca.mybatis.revealSchema',
          label: t('database.revealSql', 'SQL: Reveal table or column in Database'),
          contextMenuGroupId: 'navigation',
          contextMenuOrder: 1.46,
          run: () => {
            const position = editor.getPosition()
            const word = position && model.getWordAtPosition(position)
            const parsedNow = current()
            const sql =
              position && parsedNow && statements && sqlAt(statements, model.getOffsetAt(position))
            const session = db()
            if (!session) {
              return
            }
            if (!session.read().connected) {
              session.chooseSource()
              showDatabase()
              return
            }
            const target =
              sql &&
              word &&
              position &&
              schemaTarget(
                session.read().schema,
                sql,
                word.word,
                sql.offset - position.column + word.startColumn
              )
            if (!target) {
              toast.info(
                t(
                  'database.schemaMissing',
                  'Connect a data source and select an unambiguous table or column.'
                )
              )
              return
            }
            session.reveal(target)
            showDatabase()
          }
        })
      )
    }
  }
  const definition = monaco.languages.registerDefinitionProvider(language, {
    async provideDefinition(source, position, token, context?: { isPreview: boolean }) {
      if (source !== model || context?.isPreview || token.isCancellationRequested) {
        return null
      }
      const target = await find(position, false, token)
      if (!target || token.isCancellationRequested) {
        return null
      }
      const { worktreePath, worktreeId, runtimeEnvironmentId } = ctx
      const uri = buildNavigationTargetUri(
        monaco,
        target.filePath,
        worktreePath,
        worktreeId,
        runtimeEnvironmentId
      )
      rememberCrossFileTarget(uri.toString(), target)
      const { line, column, matchLength } = target
      return { uri, range: new monaco.Range(line, column, line, column + matchLength) }
    }
  })
  const completion = monaco.languages.registerCompletionItemProvider(language, {
    triggerCharacters: ['.', ' '],
    provideCompletionItems(source, position) {
      if (source !== model || !current() || !statements) {
        return
      }
      return mapperCompletions(monaco, model, position, statements, db()?.read().schema)
    }
  })
  const changes = model.onDidChangeContent(() => {
    search?.abort()
    clearTimeout(timer)
    timer = setTimeout(refresh, 140)
  })
  const unsubscribe = java.subscribe(refresh)
  refresh()
  return () => {
    search?.abort()
    clearTimeout(timer)
    changes.dispose()
    unsubscribe()
    marks.clear()
    definition.dispose()
    completion.dispose()
    for (const action of actions) {
      action.dispose()
    }
  }
}

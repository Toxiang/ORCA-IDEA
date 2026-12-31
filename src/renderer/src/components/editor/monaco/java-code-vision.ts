import { editor, type IDisposable } from 'monaco-editor'
import { subscribeTranslationScope, translate } from '@/i18n/i18n'
import { createCancellationToken } from '@/lib/editor/navigation/java-click-navigation-token'
import { startJavaUsagesNavigation } from '@/lib/editor/navigation/java-click-navigation-controller'
import { loadUsageDeclarations } from '@/lib/editor/navigation/java-code-vision-symbols'
import { dedupeJavaDefinitionTargets } from '@/lib/editor/navigation/java-definition-navigation'
import {
  getJavaNavigationStatusSnapshot,
  subscribeJavaNavigationStatus
} from '@/lib/editor/navigation/java-navigation-status'
import {
  isJavaSemanticContext,
  javaNavigationSessionKey,
  queryJavaSemanticNavigation
} from '@/lib/editor/navigation/java-semantic-query'
import type { JavaUsageDeclaration } from '@/lib/editor/navigation/java-usage-declarations'
import { resolveModelNavContext } from '@/lib/editor/navigation/monaco-navigation-context'
import { MAX_PARSE_BYTES } from '@/lib/editor/navigation/tree-sitter-runtime'

type Editor = editor.IStandaloneCodeEditor
type Entry = { symbol: JavaUsageDeclaration; count: number }

function readyModel(instance: Editor) {
  const model = instance.getModel()
  if (
    !model ||
    model.isDisposed() ||
    model.getLanguageId() !== 'java' ||
    model.getValueLength() > MAX_PARSE_BYTES
  ) {
    return null
  }
  const { key, status } = getJavaNavigationStatusSnapshot()
  if (!status?.authorized || status.state !== 'ready') {
    return null
  }
  const context = resolveModelNavContext(model)
  return isJavaSemanticContext(context) && javaNavigationSessionKey(context) === key ? model : null
}

function usageWidget(instance: Editor, model: editor.ITextModel, line: number, entries: Entry[]) {
  const node = document.createElement('div')
  const row = document.createElement('div')
  row.className = 'flex select-none items-center gap-3 pl-3 whitespace-nowrap'
  node.append(row)
  const version = model.getVersionId()
  const widget: editor.IContentWidget = {
    getId: () => `orca.java.usages.${line}`,
    getDomNode: () => node,
    suppressMouseDown: true,
    getPosition: () => ({
      position: { lineNumber: line, column: model.getLineMaxColumn(line) },
      preference: [editor.ContentWidgetPositionPreference.EXACT]
    })
  }
  row.style.height = `${instance.getOption(editor.EditorOption.lineHeight)}px`
  for (const { symbol, count } of entries) {
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    button.className =
      'cursor-pointer text-xs text-muted-foreground hover:text-foreground hover:underline underline-offset-2'
    button.dataset.javaUsageCount = String(count)
    button.dataset.javaUsageSymbol = symbol.name
    const label =
      count === 1
        ? translate('components.javaNavigation.singleUsage', '1 usage')
        : translate('components.javaNavigation.usageCount', '{{count}} usages', { count })
    button.textContent = entries.length === 1 ? label : `${symbol.name} · ${label}`
    button.setAttribute('aria-label', `${symbol.name} · ${label}`)
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (readyModel(instance) !== model || version !== model.getVersionId()) {
        return
      }
      const position = { lineNumber: symbol.line, column: symbol.column }
      instance.setPosition(position)
      instance.focus()
      startJavaUsagesNavigation({ editor: instance, model, position })
    })
    row.append(button)
  }
  instance.addContentWidget(widget)
  return widget
}

function trackCounts(instance: Editor, model: editor.ITextModel) {
  const widgets = new Map<number, editor.IContentWidget>()
  const counts = new Map<JavaUsageDeclaration, number>()
  let debounce: ReturnType<typeof setTimeout> | undefined
  let active = createCancellationToken()
  let disposed = false

  function clearWidgets() {
    for (const widget of widgets.values()) {
      instance.removeContentWidget(widget)
    }
    widgets.clear()
  }

  function paint(line: number, symbols: JavaUsageDeclaration[]) {
    const prior = widgets.get(line)
    if (prior) {
      instance.removeContentWidget(prior)
      widgets.delete(line)
    }
    const entries = symbols
      .filter((d) => d.line === line && counts.get(d))
      .map((symbol) => ({ symbol, count: counts.get(symbol)! }))
    if (entries.length > 0) {
      widgets.set(line, usageWidget(instance, model, line, entries))
    }
  }

  async function scan({ token }: ReturnType<typeof createCancellationToken>) {
    if (readyModel(instance) !== model || !instance.getContainerDomNode().getClientRects().length) {
      return
    }
    const declarations = await loadUsageDeclarations(model)
    if (token.isCancellationRequested || readyModel(instance) !== model) {
      return
    }
    const ranges = instance.getVisibleRanges()
    const visible = declarations.filter(({ line }) =>
      ranges.some((r) => r.startLineNumber <= line && r.endLineNumber >= line)
    )
    const lines = new Set(visible.map((s) => s.line))
    for (const [line, widget] of widgets) {
      if (!lines.has(line)) {
        instance.removeContentWidget(widget)
        widgets.delete(line)
      }
    }
    for (const line of lines) {
      if (!widgets.has(line)) {
        paint(line, visible)
      }
    }
    const pending = visible.filter((d) => !counts.has(d))
    async function next() {
      while (!token.isCancellationRequested && pending.length) {
        const symbol = pending.shift()!
        const outcome = await queryJavaSemanticNavigation({
          model,
          token,
          position: { lineNumber: symbol.line, column: symbol.column },
          kind: 'references',
          includeDeclaration: false
        })
        if (token.isCancellationRequested || readyModel(instance) !== model) {
          return
        }
        if (outcome.mode === 'semantic') {
          const targets = dedupeJavaDefinitionTargets(outcome.targets, outcome.ctx.worktreePath)
          counts.set(symbol, targets.length)
          if (targets.length) {
            paint(symbol.line, visible)
          }
        } else if (outcome.mode === 'fallback' && outcome.reason === 'empty-result') {
          counts.set(symbol, 0)
        } else {
          return
        }
      }
    }
    await Promise.all([next(), next()])
  }

  function schedule(delay: number, reset = false) {
    if (disposed) {
      return
    }
    active.cancel()
    clearTimeout(debounce)
    if (reset) {
      clearWidgets()
      counts.clear()
    }
    active = createCancellationToken()
    debounce = setTimeout(() => void scan(active).catch(() => {}), delay)
  }
  const subscriptions = [
    instance.onDidScrollChange((e) => {
      if (e.scrollTopChanged || e.scrollHeightChanged) {
        schedule(160)
      }
    }),
    instance.onDidLayoutChange(() => schedule(180)),
    instance.onDidChangeConfiguration((e) => {
      if (e.hasChanged(editor.EditorOption.lineHeight)) {
        clearWidgets()
        schedule(100)
      }
    }),
    instance.onDidChangeModelContent(() => schedule(600, true))
  ]
  const unsubscribe = subscribeTranslationScope(() => {
    clearWidgets()
    schedule(0)
  })
  schedule(300)
  return () => {
    disposed = true
    unsubscribe()
    for (const sub of subscriptions) {
      sub.dispose()
    }
    active.cancel()
    clearTimeout(debounce)
    clearWidgets()
  }
}

export function installJavaCodeVision(instance: Editor) {
  let current: editor.ITextModel | null = null
  let stop: (() => void) | undefined
  function update() {
    const model = readyModel(instance)
    if (current === model) {
      return
    }
    stop?.()
    current = model
    stop = model ? trackCounts(instance, model) : undefined
  }
  const subscriptions: IDisposable[] = [
    instance.onDidChangeModel(update),
    instance.onDidChangeModelLanguage(update),
    instance.onDidChangeModelContent(() => {
      if (
        instance.getModel()?.getLanguageId() === 'java' &&
        (!current || current.getValueLength() > MAX_PARSE_BYTES)
      ) {
        update()
      }
    })
  ]
  const unsubscribe = subscribeJavaNavigationStatus(update)
  update()
  return () => {
    unsubscribe()
    for (const sub of subscriptions) {
      sub.dispose()
    }
    stop?.()
  }
}

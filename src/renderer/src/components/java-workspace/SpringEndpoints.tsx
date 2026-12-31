import { useState } from 'react'
import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { useJavaRun } from '@/lib/java-workspace/use-java-run'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { SpringRoute } from '../../../../shared/java-navigation/java-tools'
import type { JavaWorkspaceView, MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { SpringRequestFiles } from './SpringRequestFiles'
import {
  draftIssue,
  emptyDraft,
  formatRequest,
  materialize,
  methods,
  redactOutput,
  variables,
  type HttpDraft
} from './spring-request'

type Props = { java: JavaWorkspaceView; modules: MavenModule[] }
const histories = new Map<string, HttpDraft[]>()

export function SpringEndpoints(props: Props) {
  const scopeKey = JSON.stringify([props.java.worktreeId, props.java.projectRoot])
  return <WorkspaceEndpoints key={scopeKey} scopeKey={scopeKey} {...props} />
}

function WorkspaceEndpoints({ java, modules, scopeKey }: Props & { scopeKey: string }) {
  const t = useTranslate()
  const run = useJavaRun()
  const [routes, setRoutes] = useState<SpringRoute[]>()
  const [selected, setSelected] = useState<SpringRoute>()
  const [draft, setDraft] = useState<HttpDraft>()
  const [values, setValues] = useState(new Map<string, string>())
  const [files, setFiles] = useState<'load' | 'save'>()
  const [history, setHistory] = useState(false)
  const [busy, setBusy] = useState('')
  const [response, setResponse] = useState('')
  const scope = {
    worktreeId: java.worktreeId ?? '',
    projectRoot: java.projectRoot,
    executionHostId: 'local'
  }
  const api = window.api.javaNavigation
  const previous = histories.get(scopeKey) ?? []
  const issue = draft && draftIssue(draft)
  const names = draft ? variables(draft) : []
  const locked = !!busy || !java.authorized
  const port = run.session?.output.match(/started on port (\d+)/i)?.[1] ?? '8080'
  function load(next?: HttpDraft, route?: SpringRoute) {
    setDraft(next)
    setValues(new Map())
    setSelected(route)
    setFiles(undefined)
    setHistory(false)
    setResponse('')
  }
  function patch(changes: Partial<HttpDraft>) {
    if (draft) {
      setDraft({ ...draft, ...changes })
      setValues(new Map())
      setResponse('')
    }
  }
  async function execute(request?: HttpDraft) {
    if (!api || locked) {
      return
    }
    const id = createNonSecureContextUuid()
    setResponse('')
    setBusy(id)
    try {
      if (request) {
        const payload = materialize(request, values)
        setValues(new Map())
        const data = await api.spring({ ...scope, id, action: 'send', ...payload })
        const key = formatRequest(request)
        const list = histories.get(scopeKey) ?? []
        histories.set(
          scopeKey,
          [request, ...list.filter((item) => formatRequest(item) !== key)].slice(0, 20)
        )
        setResponse(redactOutput(data.output ?? '', values))
      } else {
        const data = await api.spring({
          ...scope,
          id,
          action: 'scan',
          poms: modules.map((m) => m.pom)
        })
        load()
        setRoutes(data.routes ?? [])
        setResponse(data.output ?? '')
      }
    } catch (error) {
      setResponse(redactOutput(String(error), values))
    } finally {
      setBusy('')
    }
  }
  const label = t('springHttp.history', 'Request history')
  return (
    <section data-spring-http="" className="grid min-w-0 grid-cols-1 gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-1">
        <Button size="xs" variant="outline" disabled={locked} onClick={() => void execute()}>
          {t('javaRun.tools.routes', 'Scan endpoints')}
          {routes ? ` · ${routes.length}` : ''}
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={!!busy}
          onClick={() => load({ ...emptyDraft, port })}
        >
          HTTP
        </Button>
        <Button size="xs" variant="ghost" disabled={!!busy} onClick={() => setFiles('load')}>
          {t('springHttp.load', 'Load .http')}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          title={label}
          disabled={!!busy || !previous.length}
          aria-expanded={history}
          onClick={() => setHistory(!history)}
        >
          <History aria-hidden />
        </Button>
        {(routes || draft) && (
          <Button
            size="xs"
            variant="ghost"
            disabled={!!busy}
            onClick={() => {
              setRoutes(undefined)
              load()
            }}
          >
            {t('javaRun.tools.hideRoutes', 'Collapse')}
          </Button>
        )}
      </div>
      {history && (
        <div className="scrollbar-sleek max-h-40 overflow-auto rounded-md border border-border p-1">
          <div className="flex items-center justify-between px-1 text-muted-foreground">
            <span>{t('springHttp.historyHint', 'Load a template to replay')}</span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                histories.delete(scopeKey)
                setHistory(false)
              }}
            >
              {t('springHttp.clear', 'Clear')}
            </Button>
          </div>
          {previous.map((item) => (
            <Button
              key={formatRequest(item)}
              size="xs"
              className="w-full justify-start font-mono"
              variant="ghost"
              onClick={() => load(item)}
            >
              <span className="truncate">
                {item.method} :{item.port}
                {item.path}
              </span>
            </Button>
          ))}
        </div>
      )}
      {routes && (
        <div className="scrollbar-sleek max-h-40 overflow-auto">
          {routes.length === 0 && (
            <p className="text-muted-foreground">
              {t('springHttp.noRoutes', 'No endpoints found.')}
            </p>
          )}
          {routes.map((item) => (
            <div key={JSON.stringify(item)} className="flex min-w-0 items-center">
              <Button
                size="xs"
                className="min-w-0 flex-1 justify-start font-mono"
                variant={selected === item ? 'secondary' : 'ghost'}
                title={item.path}
                disabled={!!busy}
                onClick={() =>
                  load({ ...emptyDraft, method: item.method, path: item.path, port }, item)
                }
              >
                <span className="truncate">
                  {item.method} {item.path}
                </span>
              </Button>
              <Button
                size="xs"
                className="max-w-[45%]"
                variant="link"
                title={[item.service, item.relativePath].filter(Boolean).join(' · ')}
                onClick={() =>
                  void run.reveal(item.relativePath, item.line).catch((e) => setResponse(String(e)))
                }
              >
                <span className="truncate">
                  {item.service || item.relativePath.split(/[\\/]/).pop()}:{item.line}
                </span>
              </Button>
            </div>
          ))}
        </div>
      )}
      {draft && (
        <fieldset
          disabled={!!busy}
          className="grid min-w-0 grid-cols-1 gap-1.5 rounded-md border border-border p-2"
        >
          {selected && (
            <p className="truncate text-2xs text-muted-foreground" title={selected.relativePath}>
              {selected.service} {selected.relativePath}
            </p>
          )}
          <div className="flex items-center gap-1">
            <Select
              value={draft.method}
              disabled={!!busy}
              onValueChange={(method) =>
                patch({ method, body: method === 'GET' ? '' : draft.body })
              }
            >
              <SelectTrigger size="xs" aria-label={t('springHttp.method', 'HTTP method')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {methods.map((method) => (
                  <SelectItem key={method} value={method}>
                    {method}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="font-mono">127.0.0.1</span>
            <Input
              density="compact"
              className="min-w-14"
              inputMode="numeric"
              aria-label={t('springHttp.port', 'Port')}
              value={draft.port}
              onChange={(e) => patch({ port: e.target.value })}
            />
          </div>
          <Input
            density="compact"
            variant="code"
            aria-label={t('springHttp.path', 'HTTP path')}
            value={draft.path}
            onChange={(e) => patch({ path: e.target.value })}
          />
          <label className="grid gap-1">
            {t('springHttp.headers', 'Headers')}
            <Textarea
              variant="code"
              className="h-16 min-h-12 text-xs md:text-xs"
              aria-label={t('springHttp.headers', 'Headers')}
              placeholder="Accept: application/json"
              value={draft.headers}
              spellCheck={false}
              onChange={(e) => patch({ headers: e.target.value })}
            />
          </label>
          {draft.method !== 'GET' && (
            <Textarea
              variant="code"
              aria-label={t('springHttp.body', 'JSON body')}
              className="h-20 text-xs md:text-xs"
              value={draft.body}
              placeholder="JSON"
              onChange={(e) => patch({ body: e.target.value })}
            />
          )}
          <span className="text-2xs text-muted-foreground">
            {t(
              'springHttp.hint',
              'Use placeholders for secrets. Values are cleared after sending or editing.'
            )}{' '}
            <code className="select-text">{'Authorization: Bearer {{TOKEN}}'}</code>
          </span>
          {names.map((name) => (
            <label key={name} className="flex items-center gap-2">
              <span className="max-w-[45%] shrink-0 truncate font-mono" title={name}>
                {name}
              </span>
              <Input
                density="compact"
                type="password"
                aria-label={name}
                className="min-w-0 flex-1"
                autoComplete="off"
                value={values.get(name) ?? ''}
                onChange={(e) => setValues(new Map(values).set(name, e.target.value))}
              />
            </label>
          ))}
          {issue && (
            <p role="alert" className="text-xs text-destructive">
              {issue === 'headers'
                ? t('springHttp.badHeaders', 'Enter one unique, permitted header per line.')
                : issue === 'credentials'
                  ? t(
                      'springHttp.badSecret',
                      'Replace credentials with placeholders before saving or sending.'
                    )
                  : t(
                      'springHttp.badRequest',
                      'Check the local port, absolute path, parameters and JSON body.'
                    )}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-1">
            <Button size="xs" variant="outline" disabled={!!issue} onClick={() => setFiles('save')}>
              {t('springHttp.save', 'Save .http')}
            </Button>
            <Button
              size="xs"
              disabled={locked || !!issue || names.some((name) => !values.get(name))}
              onClick={() => void execute(draft)}
            >
              {t('javaRun.tools.send', 'Send')} {draft.method}
            </Button>
          </div>
        </fieldset>
      )}
      {busy && (
        <Button
          size="xs"
          variant="outline"
          onClick={() => void api?.spring({ ...scope, id: busy, action: 'cancel' })}
        >
          {t('javaRun.tools.cancelEdit', 'Cancel')}
        </Button>
      )}
      {response && (
        <pre
          role="status"
          className="scrollbar-sleek max-h-48 overflow-auto rounded-md bg-muted p-2 whitespace-pre-wrap break-all select-text"
        >
          {response}
        </pre>
      )}
      {files && (
        <SpringRequestFiles
          root={java.projectRoot}
          draft={files === 'save' ? draft : undefined}
          onLoad={load}
          close={() => setFiles(undefined)}
        />
      )}
    </section>
  )
}

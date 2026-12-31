import { useState, useEffect } from 'react'
import { Settings2, X } from 'lucide-react'
import { WatchValue } from '@/assets/idea-actions/java'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectItem,
  SelectValue
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type {
  JavaRunView,
  JavaVariable,
  JavaBreakpoint,
  JavaExceptionRule
} from '../../../../shared/java-navigation/java-run'
import { JavaVariableList } from './JavaDebugVariables'
import { JavaSessionStatusIcon } from './JavaSessionStatusIcon'

export function SessionTabs({ run }: { run: JavaRunView }) {
  const t = useTranslate()
  const items = run.profiles.filter((p) => run.sessions[p.key])
  if (items.length < 2) {
    return null
  }
  return (
    <div
      aria-label={t('javaRun.tools.sessions', 'Sessions')}
      className="scrollbar-sleek flex shrink-0 gap-1 overflow-x-auto border-b border-border px-2 py-1"
    >
      {items.map((p) => (
        <Button
          key={p.key}
          size="xs"
          variant={p.key === run.activeKey ? 'secondary' : 'ghost'}
          aria-pressed={p.key === run.activeKey}
          onClick={() => run.select(p.key)}
        >
          <JavaSessionStatusIcon status={run.sessions[p.key].status} />
          {p.name}
        </Button>
      ))}
    </div>
  )
}

export function JavaThreadTools({ run }: { run: JavaRunView }) {
  const t = useTranslate()
  const session = run.session
  if (!session?.threads?.length) {
    return null
  }
  return (
    <div className="flex flex-wrap items-center gap-1 px-1 pb-1 text-xs">
      <Select
        value={String(session.threadIndex ?? 0)}
        onValueChange={(i) =>
          void run.control('thread', Number(i)).catch((e) => toast.error(String(e)))
        }
      >
        <SelectTrigger
          size="xs"
          className="min-w-24 flex-1"
          aria-label={t('javaRun.tools.thread', 'Paused thread')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {session.threads.map((name, i) => (
            <SelectItem key={i} value={String(i)}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {session.frame === 0 && !!session.targets?.length && (
        <Select
          value=""
          onValueChange={(i) => {
            if (i) {
              void run.control('smart', Number(i)).catch((e) => toast.error(String(e)))
            }
          }}
        >
          <SelectTrigger size="xs" aria-label={t('javaRun.tools.smart', 'Smart step into')}>
            <SelectValue placeholder={t('javaRun.tools.smart', 'Smart step into')} />
          </SelectTrigger>
          <SelectContent>
            {session.targets.map((name, i) => (
              <SelectItem key={name} value={String(i)}>
                {name}()
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  )
}
export function JavaWatches({ run }: { run: JavaRunView }) {
  const t = useTranslate()
  const { evaluate, watches, expand } = run
  const [values, setValues] = useState<Record<string, JavaVariable>>({})
  useEffect(() => {
    let active = true
    void Promise.all(
      watches.map(async (expression) => {
        try {
          return await evaluate(expression)
        } catch (e) {
          return { name: expression, value: e instanceof Error ? e.message : String(e) }
        }
      })
    ).then((items) => {
      if (active) {
        setValues(Object.fromEntries(items.map((item) => [item.name, item])))
      }
    })
    return () => {
      active = false
    }
  }, [watches, evaluate])
  if (!watches.length) {
    return null
  }
  return (
    <div
      aria-label={t('javaRun.tools.watches', 'Watches')}
      className="mb-1 border-b border-border pb-1"
    >
      {watches.map((w) => (
        <div className="flex items-start" key={w}>
          <WatchValue className="mt-1.5 ml-1 size-3 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <JavaVariableList
              expand={expand}
              run={run}
              variables={[values[w] ?? { name: w, value: '…' }]}
            />
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('javaRun.tools.unwatch', 'Remove watch')}
            onClick={() => run.watch(w)}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
    </div>
  )
}

export function ExceptionOptions({ run }: { run: JavaRunView }) {
  const t = useTranslate()
  const [name, setName] = useState(run.rule.name)
  const [mode, setMode] = useState(run.rule.mode)
  return (
    <form
      className="flex flex-wrap items-center gap-2 border-b border-border p-2 text-xs"
      onSubmit={(e) => {
        e.preventDefault()
        run.exceptions({ name: name.trim(), mode })
      }}
    >
      <span>{t('javaRun.tools.exception', 'Exception breakpoints')}</span>
      <Select value={mode} onValueChange={(v) => setMode(v as JavaExceptionRule['mode'])}>
        <SelectTrigger size="xs" aria-label={t('javaRun.tools.exception', 'Exception breakpoints')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="off">{t('javaRun.tools.off', 'Off')}</SelectItem>
          <SelectItem value="caught">{t('javaRun.tools.caught', 'Caught')}</SelectItem>
          <SelectItem value="uncaught">{t('javaRun.tools.uncaught', 'Uncaught')}</SelectItem>
          <SelectItem value="all">{t('javaRun.tools.all', 'All')}</SelectItem>
        </SelectContent>
      </Select>
      <Input
        className="min-w-40 flex-1"
        density="compact"
        variant="code"
        placeholder="java.lang.IllegalArgumentException"
        value={name}
        maxLength={300}
        aria-label={t('javaRun.tools.exceptionType', 'Exception class, blank for any')}
        onChange={(e) => setName(e.target.value)}
      />
      <Button
        size="xs"
        variant="secondary"
        disabled={run.rule.mode === mode && run.rule.name === name.trim()}
        type="submit"
      >
        {t('javaRun.tools.apply', 'Apply')}
      </Button>
    </form>
  )
}

export function BreakpointOptions({ point, run }: { point: JavaBreakpoint; run: JavaRunView }) {
  const t = useTranslate()
  const [draft, setDraft] = useState<JavaBreakpoint>()
  return (
    <>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={t('javaRun.tools.point', 'Edit breakpoint')}
        onClick={() => setDraft(point)}
      >
        <Settings2 aria-hidden />
      </Button>
      {draft && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) {
              setDraft(undefined)
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('javaRun.tools.point', 'Edit breakpoint')}</DialogTitle>
              <DialogDescription className="break-all">
                {point.relativePath} · {point.line}
              </DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault()
                run.changePoint({
                  ...draft,
                  condition: draft.condition?.trim(),
                  log: draft.log?.trim()
                })
                setDraft(undefined)
              }}
            >
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={!draft.disabled}
                  onCheckedChange={(v) => setDraft({ ...draft, disabled: v !== true })}
                />
                {t('javaRun.tools.enabled', 'Enabled')}
              </label>
              <label className="grid gap-1">
                {t('javaRun.tools.condition', 'Condition')}
                <Input
                  variant="code"
                  placeholder="count > 0"
                  maxLength={1024}
                  value={draft.condition ?? ''}
                  onChange={(e) => setDraft({ ...draft, condition: e.target.value })}
                />
              </label>
              <label className="grid gap-1">
                {t('javaRun.tools.hit', 'Only on hit number')}
                <Input
                  type="number"
                  min={1}
                  max={2147483647}
                  value={draft.hit ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, hit: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              </label>
              <label className="grid gap-1">
                {t('javaRun.tools.log', 'Log without stopping. Use braces for expressions.')}
                <Input
                  variant="code"
                  maxLength={1024}
                  value={draft.log ?? ''}
                  placeholder="count = {count}"
                  onChange={(e) => setDraft({ ...draft, log: e.target.value })}
                />
              </label>
              <DialogFooter>
                <Button type="submit">{t('javaRun.tools.apply', 'Apply')}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

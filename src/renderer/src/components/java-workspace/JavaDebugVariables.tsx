import { LoaderCircle } from 'lucide-react'
import { AddToWatch } from '@/assets/idea-actions/java'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { pinnedFieldKey } from '@/lib/java-workspace/java-debug-persistence'
import type { JavaRunView, JavaVariable } from '../../../../shared/java-navigation/java-run'
import { JavaVariableRow } from './JavaDebugVariableRow'

type Expand = JavaRunView['expand']

export function JavaExpression({
  run,
  disabled
}: {
  run: JavaRunView
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [expression, setExpression] = useState('')
  const [result, setResult] = useState<JavaVariable>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canEvaluate = !disabled && !busy && expression.trim().length > 0

  async function evaluate(): Promise<void> {
    if (!canEvaluate) {
      return
    }
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      setResult(await run.evaluate(expression.trim()))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-1 border-b border-border pb-1" aria-busy={busy}>
      <div className="flex items-center gap-1 px-1 py-0.5">
        <Input
          variant="code"
          density="compact"
          aria-label={t('javaRun.inspect.expression', 'Evaluate expression in selected frame')}
          placeholder={t('javaRun.inspect.placeholder', 'Enter an expression and press Enter')}
          autoComplete="off"
          spellCheck={false}
          value={expression}
          disabled={disabled}
          readOnly={busy}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setExpression(event.target.value)
            setError('')
            setResult(undefined)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.stopPropagation()
              if (!event.repeat) {
                void evaluate()
              }
            }
          }}
        />
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={t('javaRun.tools.watch', 'Watch expression')}
          title={t('javaRun.tools.watch', 'Watch expression')}
          aria-pressed={run.watches.includes(expression.trim())}
          disabled={!canEvaluate}
          onClick={() => run.watch(expression)}
        >
          <AddToWatch aria-hidden />
        </Button>
        <Button
          size="xs"
          variant="secondary"
          disabled={!canEvaluate}
          onClick={() => void evaluate()}
        >
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          {t('javaRun.inspect.evaluate', 'Evaluate')}
        </Button>
      </div>
      {error && (
        <p role="alert" className="px-2 py-1 text-xs break-words text-destructive">
          {error}
        </p>
      )}
      {result && (
        <div aria-live="polite" className="mt-1 rounded-md bg-muted">
          <JavaVariableList variables={[result]} expand={run.expand} run={run} />
        </div>
      )}
    </div>
  )
}

export function JavaVariableList({
  variables,
  expand,
  run
}: {
  variables: JavaVariable[]
  expand: Expand
  run: JavaRunView
}): React.JSX.Element {
  const occurrences = new Map<string, number>()
  const isPinned = (variable: JavaVariable): boolean =>
    Boolean(
      variable.ownerType &&
      variable.fieldName &&
      run.pinnedFields.includes(pinnedFieldKey(variable.ownerType, variable.fieldName))
    )
  const ordered = variables
    .map((variable, index) => ({ variable, index }))
    .sort(
      (left, right) =>
        Number(isPinned(right.variable)) - Number(isPinned(left.variable)) ||
        left.index - right.index
    )
    .map((entry) => entry.variable)
  const renderList = (items: JavaVariable[]): React.JSX.Element => (
    <JavaVariableList variables={items} expand={expand} run={run} />
  )
  return (
    <ul className="font-mono text-xs">
      {ordered.map((variable) => {
        const identity = JSON.stringify([
          variable.name,
          variable.ref,
          variable.ownerType,
          variable.fieldName
        ])
        const count = (occurrences.get(identity) ?? 0) + 1
        occurrences.set(identity, count)
        return (
          <li key={`${identity}:${count}`}>
            <JavaVariableRow
              variable={variable}
              expand={expand}
              run={run}
              renderList={renderList}
            />
          </li>
        )
      })}
    </ul>
  )
}

import { X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type {
  JavaFieldWatchMode,
  JavaRunView,
  JavaSpecialBinding
} from '../../../../shared/java-navigation/java-run'

function detailText(
  binding: JavaSpecialBinding,
  t: (key: string, fallback: string) => string
): string {
  const detail = binding.detail ?? ''
  if (!detail || binding.status === 'pending') {
    return ''
  }
  if (detail === 'field-not-found') {
    return t('javaRun.specials.fieldNotFound', 'Field not found in the loaded class')
  }
  if (detail === 'method-not-found') {
    return t(
      'javaRun.specials.methodNotFound',
      'No method in the loaded class matches this signature'
    )
  }
  if (detail.startsWith('unsupported:')) {
    return `${t('javaRun.specials.unsupportedByJvm', 'Unsupported by this JVM or debugger')} · ${detail.slice(12)}`
  }
  if (detail.startsWith('unsupported')) {
    return t('javaRun.specials.unsupportedByJvm', 'Unsupported by this JVM or debugger')
  }
  return detail
}

function BindingStatus({ binding }: { binding: JavaSpecialBinding }): React.JSX.Element {
  const t = useTranslate()
  const label =
    binding.status === 'bound'
      ? t('javaRun.specials.bound', 'Bound')
      : binding.status === 'unsupported'
        ? t('javaRun.specials.unsupported', 'Unsupported')
        : t('javaRun.specials.pending', 'Waiting for class load')
  const detail = detailText(binding, t)
  return (
    <span className="flex min-w-0 items-center gap-1 font-sans">
      <span
        data-special-status={binding.status}
        className="shrink-0 rounded bg-muted px-1 text-2xs text-muted-foreground"
      >
        {label}
      </span>
      {detail && (
        <span className="min-w-0 truncate text-2xs text-muted-foreground" title={detail}>
          {detail}
        </span>
      )}
    </span>
  )
}

function methodTarget(point: { className: string; methodName: string; signature: string }): string {
  const signature = point.signature.trim()
  const suffix = signature ? (signature.startsWith('(') ? signature : `(${signature})`) : '(*)'
  return `${point.className}.${point.methodName}${suffix}`
}

export function JavaDebugSpecials({ run }: { run: JavaRunView }): React.JSX.Element {
  const t = useTranslate()
  const session = run.session
  const [fieldClass, setFieldClass] = useState('')
  const [fieldName, setFieldName] = useState('')
  const [fieldMode, setFieldMode] = useState<JavaFieldWatchMode>('write')
  const [fieldError, setFieldError] = useState('')
  const [methodClass, setMethodClass] = useState('')
  const [methodName, setMethodName] = useState('')
  const [methodSignature, setMethodSignature] = useState('')
  const [methodEntry, setMethodEntry] = useState(true)
  const [methodExit, setMethodExit] = useState(true)
  const [methodError, setMethodError] = useState('')
  const statusFor = (id: string): JavaSpecialBinding | undefined =>
    session?.specials?.find((item) => item.id === id)
  const modeLabel = (mode: JavaFieldWatchMode): string =>
    mode === 'write'
      ? t('javaRun.specials.modeWrite', 'Write')
      : mode === 'read'
        ? t('javaRun.specials.modeRead', 'Read')
        : t('javaRun.specials.modeReadWrite', 'Read/write')

  return (
    <>
      <section
        aria-label={t('javaRun.specials.fields', 'Field watchpoints')}
        className="border-b border-border p-2 text-xs"
        data-testid="java-field-watchpoints"
      >
        <h4 className="mb-1 font-medium">{t('javaRun.specials.fields', 'Field watchpoints')}</h4>
        {run.fieldWatchpoints.length === 0 ? (
          <p className="mb-1 text-muted-foreground">
            {t('javaRun.specials.emptyFields', 'No field watchpoints yet.')}
          </p>
        ) : (
          <ul className="mb-1 space-y-0.5">
            {run.fieldWatchpoints.map((point) => {
              const binding = statusFor(point.id)
              const location = `${point.className}.${point.fieldName}`
              return (
                <li
                  key={point.id}
                  data-testid="java-field-watchpoint"
                  data-id={point.id}
                  className="rounded px-1 py-0.5"
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <code className="min-w-0 truncate font-mono" title={location}>
                      {location}
                    </code>
                    <span className="shrink-0 rounded bg-muted px-1 text-2xs text-muted-foreground">
                      {modeLabel(point.mode)}
                    </span>
                    {binding && <BindingStatus binding={binding} />}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="ml-auto shrink-0"
                      aria-label={t(
                        'javaRun.specials.removeField',
                        'Remove field watchpoint {{location}}',
                        {
                          location
                        }
                      )}
                      onClick={() => run.removeFieldWatchpoint(point.id)}
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <form
          className="flex flex-wrap items-center gap-1"
          data-testid="java-field-watchpoint-form"
          onSubmit={(event) => {
            event.preventDefault()
            const className = fieldClass.trim()
            const field = fieldName.trim()
            if (!className || !field) {
              setFieldError(
                t('javaRun.specials.fieldRequired', 'Enter a class name and field name')
              )
              return
            }
            if (className.length > 512 || field.length > 512) {
              setFieldError(t('javaRun.specials.tooLong', 'Class or member name is too long'))
              return
            }
            setFieldError('')
            run.addFieldWatchpoint({ className, fieldName: field, mode: fieldMode, enabled: true })
            setFieldName('')
          }}
        >
          <Input
            variant="code"
            density="compact"
            data-testid="java-field-class"
            aria-label={t('javaRun.specials.className', 'Class name')}
            placeholder={t('javaRun.specials.classPlaceholder', 'com.example.Order')}
            maxLength={512}
            value={fieldClass}
            onChange={(event) => {
              setFieldClass(event.target.value)
              setFieldError('')
            }}
          />
          <Input
            variant="code"
            density="compact"
            data-testid="java-field-name"
            aria-label={t('javaRun.specials.fieldName', 'Field name')}
            placeholder={t('javaRun.specials.fieldPlaceholder', 'status')}
            maxLength={512}
            value={fieldName}
            onChange={(event) => {
              setFieldName(event.target.value)
              setFieldError('')
            }}
          />
          <Select
            value={fieldMode}
            onValueChange={(value) => setFieldMode(value as JavaFieldWatchMode)}
          >
            <SelectTrigger
              size="xs"
              aria-label={t('javaRun.specials.fieldMode', 'Field watch mode')}
              data-testid="java-field-mode"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="write">{t('javaRun.specials.modeWrite', 'Write')}</SelectItem>
              <SelectItem value="read">{t('javaRun.specials.modeRead', 'Read')}</SelectItem>
              <SelectItem value="readWrite">
                {t('javaRun.specials.modeReadWrite', 'Read/write')}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button size="xs" variant="secondary" type="submit">
            {t('javaRun.specials.addField', 'Add field watch')}
          </Button>
        </form>
        {fieldError && (
          <p role="alert" className="mt-1 text-destructive">
            {fieldError}
          </p>
        )}
      </section>
      <section
        aria-label={t('javaRun.specials.methods', 'Method breakpoints')}
        className="border-b border-border p-2 text-xs"
        data-testid="java-method-breakpoints"
      >
        <h4 className="mb-1 font-medium">{t('javaRun.specials.methods', 'Method breakpoints')}</h4>
        {run.methodBreakpoints.length === 0 ? (
          <p className="mb-1 text-muted-foreground">
            {t('javaRun.specials.emptyMethods', 'No method breakpoints yet.')}
          </p>
        ) : (
          <ul className="mb-1 space-y-0.5">
            {run.methodBreakpoints.map((point) => {
              const binding = statusFor(point.id)
              const target = methodTarget(point)
              const flags = [
                point.entry ? t('javaRun.specials.entryShort', 'Entry') : '',
                point.exit ? t('javaRun.specials.exitShort', 'Exit') : ''
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <li
                  key={point.id}
                  data-testid="java-method-breakpoint"
                  data-id={point.id}
                  className="rounded px-1 py-0.5"
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <code className="min-w-0 truncate font-mono" title={target}>
                      {target}
                    </code>
                    <span className="shrink-0 rounded bg-muted px-1 text-2xs text-muted-foreground">
                      {flags}
                    </span>
                    {binding && <BindingStatus binding={binding} />}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="ml-auto shrink-0"
                      aria-label={t(
                        'javaRun.specials.removeMethod',
                        'Remove method breakpoint {{target}}',
                        {
                          target
                        }
                      )}
                      onClick={() => run.removeMethodBreakpoint(point.id)}
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <form
          className="flex flex-wrap items-center gap-1"
          data-testid="java-method-breakpoint-form"
          onSubmit={(event) => {
            event.preventDefault()
            const className = methodClass.trim()
            const method = methodName.trim()
            const signature = methodSignature.trim()
            if (!className || !method) {
              setMethodError(
                t('javaRun.specials.methodRequired', 'Enter a class name and method name')
              )
              return
            }
            if (!methodEntry && !methodExit) {
              setMethodError(t('javaRun.specials.entryOrExit', 'Select entry, exit, or both'))
              return
            }
            if (className.length > 512 || method.length > 512 || signature.length > 1024) {
              setMethodError(t('javaRun.specials.tooLong', 'Class or member name is too long'))
              return
            }
            setMethodError('')
            run.addMethodBreakpoint({
              className,
              methodName: method,
              signature,
              entry: methodEntry,
              exit: methodExit,
              enabled: true
            })
            setMethodName('')
            setMethodSignature('')
          }}
        >
          <Input
            variant="code"
            density="compact"
            data-testid="java-method-class"
            aria-label={t('javaRun.specials.className', 'Class name')}
            placeholder={t('javaRun.specials.classPlaceholder', 'com.example.Order')}
            maxLength={512}
            value={methodClass}
            onChange={(event) => {
              setMethodClass(event.target.value)
              setMethodError('')
            }}
          />
          <Input
            variant="code"
            density="compact"
            data-testid="java-method-name"
            aria-label={t('javaRun.specials.methodName', 'Method name')}
            placeholder={t('javaRun.specials.methodPlaceholder', 'setStatus')}
            maxLength={512}
            value={methodName}
            onChange={(event) => {
              setMethodName(event.target.value)
              setMethodError('')
            }}
          />
          <Input
            variant="code"
            density="compact"
            data-testid="java-method-signature"
            aria-label={t('javaRun.specials.signature', 'Parameter signature')}
            placeholder={t('javaRun.specials.signaturePlaceholder', '(String) or (String, int)')}
            maxLength={1024}
            value={methodSignature}
            onChange={(event) => {
              setMethodSignature(event.target.value)
              setMethodError('')
            }}
          />
          <label className="flex items-center gap-1">
            <Checkbox
              checked={methodEntry}
              onCheckedChange={(value) => setMethodEntry(value === true)}
            />
            {t('javaRun.specials.entry', 'Entry')}
          </label>
          <label className="flex items-center gap-1">
            <Checkbox
              checked={methodExit}
              onCheckedChange={(value) => setMethodExit(value === true)}
            />
            {t('javaRun.specials.exit', 'Exit')}
          </label>
          <Button size="xs" variant="secondary" type="submit">
            {t('javaRun.specials.addMethod', 'Add method breakpoint')}
          </Button>
        </form>
        <p className="mt-1 text-2xs text-muted-foreground">
          {t(
            'javaRun.specials.signatureHint',
            'Signature accepts (String, int), String,int, or a JVM descriptor; blank matches all overloads.'
          )}
        </p>
        {methodError && (
          <p role="alert" className="mt-1 text-destructive">
            {methodError}
          </p>
        )}
      </section>
    </>
  )
}

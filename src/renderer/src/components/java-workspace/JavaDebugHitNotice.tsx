import { useTranslate } from '@/i18n/use-translate'
import type { JavaDebugHit } from '../../../../shared/java-navigation/java-run'

export function JavaDebugHitNotice({ hit }: { hit: JavaDebugHit }): React.JSX.Element {
  const t = useTranslate()
  const kind =
    hit.kind === 'field-write'
      ? t('javaRun.specials.hitFieldWrite', 'Field write')
      : hit.kind === 'field-read'
        ? t('javaRun.specials.hitFieldRead', 'Field read')
        : hit.kind === 'method-entry'
          ? t('javaRun.specials.hitMethodEntry', 'Method entry')
          : t('javaRun.specials.hitMethodExit', 'Method exit')
  const target =
    hit.kind === 'method-entry' || hit.kind === 'method-exit'
      ? `${hit.className}.${hit.signature || hit.memberName}`
      : `${hit.className}.${hit.memberName}`
  return (
    <div
      role="status"
      data-java-debug-hit={hit.kind}
      data-hit-class={hit.className}
      data-hit-member={hit.memberName}
      data-hit-signature={hit.signature ?? ''}
      data-hit-old={hit.oldValue ?? ''}
      data-hit-new={hit.newValue ?? ''}
      className="mx-1 mt-1 rounded-md border border-border bg-muted/50 px-2 py-1 font-mono text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-sans font-medium text-destructive">{kind}</span>
        <span className="min-w-0 break-all" title={target}>
          {target}
        </span>
      </div>
      {hit.kind === 'field-write' && (
        <div className="mt-0.5 flex flex-wrap items-center gap-1 break-all">
          <span className="font-sans text-muted-foreground">
            {t('javaRun.specials.oldValue', 'Old value')}
          </span>
          <code data-hit-role="old">{hit.oldValue ?? 'null'}</code>
          <span aria-hidden>→</span>
          <span className="font-sans text-muted-foreground">
            {t('javaRun.specials.newValue', 'New value')}
          </span>
          <code data-hit-role="new">{hit.newValue ?? 'null'}</code>
        </div>
      )}
      {hit.kind === 'field-read' && (
        <div className="mt-0.5 flex flex-wrap items-center gap-1 break-all">
          <span className="font-sans text-muted-foreground">
            {t('javaRun.specials.value', 'Value')}
          </span>
          <code data-hit-role="value">{hit.newValue ?? 'null'}</code>
        </div>
      )}
    </div>
  )
}

import { memo, useMemo, type ReactNode } from 'react'
import { Check, ChevronDown, ClipboardCheck, Copy, GitBranch, Info } from 'lucide-react'
import { toast } from 'sonner'
import { useClipboardTextCopyFeedback } from '@/hooks/clipboard/use-clipboard-text-copy-feedback'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import type { BranchPickerRow } from './branch-picker-rows'
import { useBranchPicker, type BranchPickerOptions } from './use-branch-picker'

export type BranchPickerProps = BranchPickerOptions & {
  quick?: {
    actions: {
      label: string
      icon: React.ElementType
      disabled?: boolean
      invoke: () => void
    }[]
    upstream?: string
    create?: boolean
  }
  blocker: string | null
  dirtyOnlyBlocker?: boolean
  /** Replaces the header trigger; it must forward a ref and props to a button. */
  trigger?: ReactNode
  anchor?: ReactNode
  onCloseAutoFocus?: (event: Event) => void
  /** Adds a copy button to the current branch's row. */
  showCopyBranch?: boolean
}
export function BranchPicker({
  branch,
  quick,
  blocker,
  dirtyOnlyBlocker = false,
  trigger,
  anchor,
  onCloseAutoFocus,
  showCopyBranch,
  ...options
}: BranchPickerProps) {
  const t = useTranslate()
  useUiLanguageRevision()
  const picker = useBranchPicker({ ...options, branch })
  const disabled = blocker !== null || picker.pending
  // Keep copying the displayed branch available while localBranches is loading or unreachable.
  const fallbackCurrentRow = useMemo<BranchPickerRow | null>(() => {
    if (
      !picker.open ||
      !showCopyBranch ||
      !branch ||
      picker.rows.some(
        (row) => row.current || (row.target.kind === 'local' && row.target.name === branch)
      )
    ) {
      return null
    }
    return { target: { kind: 'local', name: branch }, label: branch, current: true }
  }, [picker.open, showCopyBranch, branch, picker.rows])
  // Use the same keyed list so a pending copy survives discovery of the current branch.
  const rows = fallbackCurrentRow ? [fallbackCurrentRow, ...picker.rows] : picker.rows
  const renderRow = (row: BranchPickerRow) => (
    <BranchRow
      key={`${row.target.kind}:${row.target.name}`}
      row={row}
      branch={branch}
      upstream={quick?.upstream}
      openedAt={picker.openedAt}
      disabled={row.target.kind === 'new' && dirtyOnlyBlocker ? picker.pending : disabled}
      onSelect={picker.select}
      showCopy={row.current && showCopyBranch}
    />
  )
  const recent = rows
    .filter(
      (row) =>
        row.current ||
        (row.target.kind === 'local' &&
          row.committedAt &&
          picker.openedAt - row.committedAt < 7 * 24 * 60 * 60 * 1000)
    )
    .slice(0, 3)
  const groups = quick
    ? [
        {
          label: t('components.workspaceGit.recent', 'Recent'),
          rows: recent
        },
        {
          label: t('components.workspaceGit.local', 'Local branches'),
          rows: rows.filter((row) => row.target.kind === 'local' && !recent.includes(row))
        },
        {
          label: t('components.workspaceGit.remote', 'Remote branches'),
          rows: rows.filter((row) => row.target.kind === 'remote')
        },
        {
          label: t('components.workspaceGit.create', 'New branch'),
          rows: rows.filter((row) => row.target.kind === 'new')
        }
      ]
    : []
  return (
    <Popover open={picker.open} onOpenChange={picker.setOpen}>
      {anchor ? (
        <PopoverAnchor asChild>{anchor}</PopoverAnchor>
      ) : (
        <PopoverTrigger asChild>
          {trigger ?? (
            <button
              type="button"
              aria-label={t('sourceControl.branchPicker.switch', 'Switch branch: {{branch}}', {
                branch
              })}
              className="flex min-w-0 items-center gap-1 rounded-sm font-mono text-[10.5px] font-medium text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <GitBranch className="size-3 shrink-0" />
              <span className="truncate">{branch}</span>
              <ChevronDown className="size-3 shrink-0" />
            </button>
          )}
        </PopoverTrigger>
      )}
      <PopoverContent
        align="start"
        data-project-branch-picker={quick ? '' : undefined}
        tone={quick ? 'panel' : undefined}
        className={quick ? 'w-96 max-w-[calc(100vw-1rem)]' : 'w-80'}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={
              quick
                ? quick.create
                  ? t('components.workspaceGit.enterBranch', 'Enter a new branch name')
                  : t('components.workspaceGit.search', 'Search branches and actions')
                : t('sourceControl.branchPicker.search', 'Search branches')
            }
            value={picker.query}
            onValueChange={picker.setQuery}
          />
          {[
            quick?.create && dirtyOnlyBlocker ? null : blocker,
            picker.error ?? picker.discoveryError
          ].map(
            (reason) =>
              reason && (
                <p
                  key={reason}
                  role="status"
                  className="flex items-start gap-2 border-b bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
                >
                  <Info className="mt-px size-3.5 shrink-0" />
                  {reason}
                </p>
              )
          )}
          <CommandList className={quick ? 'max-h-[min(28rem,60vh)]' : undefined}>
            {quick &&
              !quick.create &&
              quick.actions
                .filter((action) =>
                  action.label.toLowerCase().includes(picker.query.trim().toLowerCase())
                )
                .map(({ icon: Icon, label, invoke, disabled }) => (
                  <CommandItem
                    key={label}
                    value={`action:${label}`}
                    disabled={disabled || picker.pending}
                    onSelect={() => {
                      picker.setOpen(false)
                      invoke()
                    }}
                    selection="palette"
                  >
                    <Icon className="size-3.5 text-muted-foreground" />
                    {label}
                  </CommandItem>
                ))}
            {quick
              ? groups.map((group) =>
                  group.rows.length > 0 && (!quick.create || group === groups[3]) ? (
                    <CommandGroup key={group.label} heading={group.label}>
                      {group.rows.map(renderRow)}
                    </CommandGroup>
                  ) : null
                )
              : rows.map(renderRow)}
            {quick?.create && !groups[3].rows.length && (
              <p className="px-3 py-3 text-xs text-muted-foreground">
                {t(
                  'components.workspaceGit.newHint',
                  'Use an unused branch name to create it from HEAD.'
                )}
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

const BranchRow = memo(function BranchRow({
  row,
  upstream,
  branch,
  openedAt,
  disabled,
  onSelect,
  showCopy
}: {
  row: BranchPickerRow
  upstream?: string
  branch: string
  openedAt: number
  disabled: boolean
  onSelect: (row: BranchPickerRow) => Promise<void>
  showCopy?: boolean
}) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  useUiLanguageRevision()
  return (
    <CommandItem
      value={`${row.target.kind}:${row.target.name}`}
      data-current={row.current ? 'true' : undefined}
      selection="palette"
      // A disabled item swallows pointer events, so a row carrying the copy button stays enabled; select ignores it.
      disabled={(row.current && !showCopy) || (!row.current && disabled)}
      onSelect={() => void onSelect(row)}
    >
      <span className="min-w-0 flex-1 truncate">
        {row.target.kind === 'new'
          ? t('sourceControl.branchPicker.create', 'Create branch {{name}} from {{branch}}', {
              name: row.label,
              branch
            })
          : row.label}
      </span>
      {row.current ? (
        <>
          {upstream && (
            <span className="max-w-[42%] truncate text-xs text-muted-foreground" title={upstream}>
              {upstream}
            </span>
          )}
          {showCopy && <BranchCopyButton branch={row.target.name} />}
          <Check className="size-3" />
        </>
      ) : row.target.kind === 'remote' ? (
        <span className="text-xs text-muted-foreground">
          {t('sourceControl.branchPicker.remote', 'remote')}
        </span>
      ) : row.committedAt ? (
        <span className="text-xs text-muted-foreground">
          {formatUiRelativeTime(row.committedAt - openedAt, intlLocale)}
        </span>
      ) : null}
    </CommandItem>
  )
})

function BranchCopyButton({ branch }: { branch: string }) {
  const t = useTranslate()
  const { copyText, status, feedbackId } = useClipboardTextCopyFeedback(branch, {
    onCopyError: () =>
      toast.error(t('auto.components.editor.CheckRunCopyButton.failed', "Couldn't copy"))
  })
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-5"
        aria-label={t('sourceControl.branchPicker.copy', 'Copy branch name')}
        onClick={(event) => {
          // The row owns selection; copying must not reach it.
          event.stopPropagation()
          void copyText()
        }}
        onKeyDown={(event) => {
          // cmdk's root turns Enter into a select of the highlighted row.
          if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation()
          }
        }}
      >
        {status === 'copied' ? (
          <ClipboardCheck className="size-3 text-status-success" />
        ) : (
          <Copy className="size-3" />
        )}
      </Button>
      <span role="status" className="sr-only">
        {status === 'copied' && (
          <span key={feedbackId}>
            {t('auto.components.editor.CheckRunCopyButton.copied', 'Copied')}
          </span>
        )}
      </span>
    </>
  )
}

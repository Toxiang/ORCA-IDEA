import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { DataSource, QueryResult } from '../../../../shared/database'

export function groupTables(result: QueryResult) {
  const groups = new Map<string, Map<string, { name: string; type: string }[]>>()
  for (const [schema, table, column, type] of result.rows) {
    if (!schema || !table || !column) {
      continue
    }
    let tables = groups.get(schema)
    if (!tables) {
      tables = new Map()
      groups.set(schema, tables)
    }
    const columns = tables.get(table) ?? []
    columns.push({ name: column, type: type ?? '' })
    tables.set(table, columns)
  }
  return groups
}

export function locationLabel(source: DataSource): string {
  return source.engine === 'sqlite'
    ? source.file
    : `${source.user}@${source.host}:${source.port}/${source.database}`
}

export function databaseLabel(source: DataSource): string {
  if (source.engine !== 'sqlite') {
    return source.database
  }
  const parts = source.file.replaceAll('\\', '/').split('/')
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (parts[i]) {
      return parts[i]
    }
  }
  return source.file
}

export function engineLabel(source: DataSource): string {
  return { sqlite: 'SQLite', mysql: 'MySQL', postgresql: 'PostgreSQL' }[source.engine]
}

export function TreeRow({
  depth,
  open,
  hasChildren,
  selected,
  icon,
  label,
  badge,
  title,
  mono,
  disabled,
  ariaLabel,
  onClick,
  onToggle
}: {
  depth: number
  open?: boolean
  hasChildren?: boolean
  selected?: boolean
  icon: ReactNode
  label: string
  badge?: ReactNode
  title?: string
  mono?: boolean
  disabled?: boolean
  ariaLabel?: string
  onClick?: () => void
  onToggle?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const content = (
    <>
      {icon}
      <span className={cn('min-w-0 flex-1 truncate', mono && 'font-mono')}>{label}</span>
      {badge}
    </>
  )
  return (
    <div
      role="treeitem"
      aria-expanded={hasChildren ? open : undefined}
      aria-selected={selected || undefined}
      data-selected={selected || undefined}
      style={{ paddingLeft: 4 + depth * 12 }}
      className={cn(
        'flex h-7 min-w-0 items-center gap-0.5 rounded-md pr-1.5 text-xs transition-colors',
        selected
          ? 'bg-accent text-accent-foreground'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      )}
    >
      {hasChildren ? (
        <button
          type="button"
          aria-label={open ? t('database.collapse', 'Collapse') : t('database.expand', 'Expand')}
          aria-expanded={open}
          className="flex size-5 shrink-0 items-center justify-center rounded-sm outline-none hover:bg-background/40 focus-visible:ring-1 focus-visible:ring-ring"
          onClick={(event) => {
            event.stopPropagation()
            onToggle?.()
          }}
        >
          <ChevronRight
            className={cn('size-3 transition-transform', open && 'rotate-90')}
            aria-hidden
          />
        </button>
      ) : (
        <span className="size-5 shrink-0" aria-hidden />
      )}
      {onClick ? (
        <button
          type="button"
          title={title ?? label}
          aria-label={ariaLabel ?? title ?? label}
          disabled={disabled}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left text-xs outline-none disabled:pointer-events-none disabled:opacity-45 focus-visible:ring-1 focus-visible:ring-ring"
          onClick={onClick}
        >
          {content}
        </button>
      ) : (
        <div
          title={title ?? label}
          aria-label={ariaLabel ?? title ?? label}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5"
        >
          {content}
        </div>
      )}
    </div>
  )
}

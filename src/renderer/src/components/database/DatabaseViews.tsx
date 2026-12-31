import type { LucideIcon } from 'lucide-react'
import {
  SQLiteSource,
  MySqlSource,
  PostgreSqlSource,
  DatabaseObject,
  DatabaseSchema,
  TableGroup,
  DatabaseTableIcon,
  DatabaseColumn
} from '@/assets/idea-actions/database'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { DataSource, DatabaseTable, QueryResult } from '../../../../shared/database'
import type { SchemaTarget } from './database-session'
import {
  databaseLabel,
  engineLabel,
  groupTables,
  locationLabel,
  TreeRow
} from './DatabaseTreeParts'

const engineIcons = { sqlite: SQLiteSource, mysql: MySqlSource, postgresql: PostgreSqlSource }

export function Tool({
  label,
  icon: Icon,
  action,
  disabled
}: {
  label: string
  icon: LucideIcon
  action: () => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={label}
          disabled={disabled}
          onClick={action}
        >
          <Icon aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function DatabaseObjectTree({
  sources,
  selected,
  connected,
  schema,
  target,
  disabled,
  loadingSchema,
  onSelectSource,
  onPreview
}: {
  sources: DataSource[]
  selected: string | null
  connected: boolean
  schema: QueryResult | null
  target?: SchemaTarget
  disabled: boolean
  loadingSchema?: boolean
  onSelectSource: (id: string) => void
  onPreview: (table: DatabaseTable) => void
}): React.JSX.Element {
  const t = useTranslate()
  const groups = useMemo(() => (schema ? groupTables(schema) : new Map()), [schema])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set())
  const toggleCollapsed = (key: string): void => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }
  const toggleTable = (key: string): void => {
    setExpandedTables((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }
  const source = sources.find((item) => item.id === selected)
  const sourceExpanded = !!source && connected && !collapsed.has(`source:${source.id}`)
  const databaseExpanded = !collapsed.has('database')
  return (
    <div
      role="tree"
      aria-label={t('database.objects', 'Database objects')}
      data-database-tree=""
      className="scrollbar-sleek min-h-0 flex-1 overflow-auto px-1 py-1"
    >
      {sources.map((item) => {
        const EngineIcon = engineIcons[item.engine]
        const isSelected = item.id === selected
        const isConnected = isSelected && connected
        const expanded = isConnected && sourceExpanded
        return (
          <div key={item.id} data-database-source-id={item.id}>
            <TreeRow
              depth={0}
              hasChildren={isConnected}
              open={expanded}
              selected={isSelected}
              icon={
                <span aria-hidden className="relative size-4 shrink-0">
                  <EngineIcon className="size-4" />
                  {isConnected && (
                    <span className="absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full bg-status-success ring-1 ring-background" />
                  )}
                </span>
              }
              label={item.name}
              title={locationLabel(item)}
              badge={
                <span className="shrink-0 text-2xs text-muted-foreground/70">
                  {engineLabel(item)}
                </span>
              }
              ariaLabel={
                isConnected
                  ? [item.name, t('database.connected', 'Connected')].join(', ')
                  : item.name
              }
              onClick={() => {
                onSelectSource(item.id)
                if (isConnected) {
                  toggleCollapsed(`source:${item.id}`)
                }
              }}
              onToggle={() => toggleCollapsed(`source:${item.id}`)}
            />
            {expanded && (
              <div role="group" data-database-connected-source={item.id}>
                <TreeRow
                  depth={1}
                  hasChildren
                  open={databaseExpanded}
                  icon={<DatabaseObject className="size-4 shrink-0" aria-hidden />}
                  label={databaseLabel(item)}
                  title={locationLabel(item)}
                  ariaLabel={databaseLabel(item)}
                  onClick={() => toggleCollapsed('database')}
                  onToggle={() => toggleCollapsed('database')}
                />
                {databaseExpanded && (
                  <div role="group">
                    {loadingSchema && !schema ? (
                      <p className="px-2 py-1 text-2xs text-muted-foreground">
                        {t('database.loadingSchema', 'Loading database objects…')}
                      </p>
                    ) : groups.size === 0 ? (
                      <p className="px-2 py-1 text-2xs text-muted-foreground">
                        {t('database.empty', 'No visible tables.')}
                      </p>
                    ) : (
                      Array.from(groups, ([schemaName, tables]) => {
                        const schemaKey = `schema:${schemaName}`
                        const tablesKey = `tables:${schemaName}`
                        const schemaOpen = !collapsed.has(schemaKey)
                        const tablesOpen = !collapsed.has(tablesKey)
                        return (
                          <div key={schemaName} data-database-schema={schemaName}>
                            <TreeRow
                              depth={2}
                              hasChildren
                              open={schemaOpen}
                              selected={target?.schema === schemaName}
                              icon={<DatabaseSchema className="size-4 shrink-0" aria-hidden />}
                              label={schemaName}
                              badge={
                                <span className="shrink-0 text-2xs text-muted-foreground/70">
                                  {tables.size}
                                </span>
                              }
                              ariaLabel={schemaName}
                              onClick={() => toggleCollapsed(schemaKey)}
                              onToggle={() => toggleCollapsed(schemaKey)}
                            />
                            {schemaOpen && (
                              <div role="group">
                                <TreeRow
                                  depth={3}
                                  hasChildren
                                  open={tablesOpen}
                                  icon={<TableGroup className="size-4 shrink-0" aria-hidden />}
                                  label={t('database.tables', 'Tables')}
                                  badge={
                                    <span className="shrink-0 text-2xs text-muted-foreground/70">
                                      {tables.size}
                                    </span>
                                  }
                                  ariaLabel={t('database.tables', 'Tables')}
                                  onClick={() => toggleCollapsed(tablesKey)}
                                  onToggle={() => toggleCollapsed(tablesKey)}
                                />
                                {tablesOpen && (
                                  <div role="group">
                                    {Array.from(tables, ([table, columns]) => {
                                      const tableKey = `table:${schemaName}:${table}`
                                      const tableSelected =
                                        !!target &&
                                        target.schema === schemaName &&
                                        target.table === table
                                      const tableOpen =
                                        expandedTables.has(tableKey) ||
                                        (tableSelected && !!target?.column)
                                      return (
                                        <div key={table} data-database-table={table}>
                                          <TreeRow
                                            depth={4}
                                            hasChildren
                                            open={tableOpen}
                                            selected={tableSelected}
                                            icon={
                                              <DatabaseTableIcon
                                                className="size-3.5 shrink-0"
                                                aria-hidden
                                              />
                                            }
                                            label={table}
                                            mono
                                            title={t('database.previewTable', 'Preview {{name}}', {
                                              name: table
                                            })}
                                            ariaLabel={table}
                                            disabled={disabled}
                                            onClick={() => onPreview({ schema: schemaName, table })}
                                            onToggle={() => toggleTable(tableKey)}
                                          />
                                          {tableOpen && (
                                            <div role="group">
                                              {columns.map((column) => (
                                                <TreeRow
                                                  key={column.name}
                                                  depth={5}
                                                  selected={
                                                    tableSelected && target?.column === column.name
                                                  }
                                                  icon={
                                                    <DatabaseColumn
                                                      className="size-3.5 shrink-0"
                                                      aria-hidden
                                                    />
                                                  }
                                                  label={column.name}
                                                  mono
                                                  badge={
                                                    <span className="max-w-[45%] shrink-0 truncate text-2xs text-muted-foreground/70">
                                                      {column.type}
                                                    </span>
                                                  }
                                                  ariaLabel={`${column.name} ${column.type}`}
                                                />
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                    {schema?.truncated && (
                      <p className="px-2 py-1 text-2xs text-muted-foreground">
                        {t('database.schemaLimit', 'Only part of this schema is shown.')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { RepoMark } from '@/components/repo/RepoMark'
import { cn } from '@/lib/class-names'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { getSidebarHeaderVisual } from './header-visuals'
import { resolveProjectGroupHeaderColor } from './project-header-color'

export function SectionHeaderMark({
  row,
  groupBy,
  visual
}: {
  row: GroupHeaderRow
  groupBy: string
  visual: ReturnType<typeof getSidebarHeaderVisual>
}) {
  const color = resolveProjectGroupHeaderColor({
    groupBy,
    headerKey: row.key,
    badgeColor: row.repo?.badgeColor
  })
  if (row.repo && color) {
    return <RepoMark repo={row.repo} size="md" />
  }
  return (
    <div className={cn('flex size-4 shrink-0 items-center justify-center', visual.tone)}>
      {row.repo ? (
        <RepoIconGlyph
          repoIcon={row.repo.repoIcon}
          repoKind={row.repo.kind}
          className="size-4"
          iconClassName="size-3.5"
        />
      ) : (
        <visual.icon className="size-3" />
      )}
    </div>
  )
}

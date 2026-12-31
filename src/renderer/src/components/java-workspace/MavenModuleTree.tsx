import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  MavenProject,
  MavenModuleIcon,
  MavenLifecycle,
  MavenPhase,
  MavenGoal,
  MavenPlugin,
  MavenDependencies,
  MavenRepositories,
  MavenArtifact
} from '@/assets/idea-actions/java'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { MavenModule } from '@/lib/java-workspace/use-java-workspace'

const LIFECYCLE = [
  'clean',
  'validate',
  'compile',
  'test',
  'package',
  'verify',
  'install',
  'site',
  'deploy'
]

export function MavenTreeBranch({
  title,
  children,
  defaultOpen = false,
  icon,
  detail
}: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
  icon?: ReactNode
  detail?: string
}): React.JSX.Element {
  return (
    <details open={defaultOpen} className="[&[open]>summary>svg:first-child]:rotate-90">
      <summary
        title={detail ?? title}
        className="flex h-7 min-w-0 cursor-pointer list-none items-center gap-1.5 rounded-md px-1.5 text-xs hover:bg-accent focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
      >
        <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
        {icon}
        <span className="truncate">{title}</span>
      </summary>
      <div className="ml-2.5 border-l border-border pl-1.5">{children}</div>
    </details>
  )
}

function TreeRow({
  open,
  onClick,
  selected,
  icon,
  label,
  count,
  title,
  ariaLabel,
  ariaExpanded,
  mono,
  disabled
}: {
  open?: boolean
  onClick: () => void
  selected?: boolean
  icon: ReactNode
  label: string
  count?: number
  title?: string
  ariaLabel?: string
  ariaExpanded?: boolean
  mono?: boolean
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-label={ariaLabel ?? label}
      aria-expanded={ariaExpanded}
      aria-current={selected ? 'true' : undefined}
      data-selected={selected || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-left text-xs transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45',
        selected
          ? 'bg-accent text-accent-foreground'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      )}
    >
      {open === undefined ? (
        <span className="size-3 shrink-0" aria-hidden />
      ) : (
        <ChevronRight
          className={cn('size-3 shrink-0 transition-transform', open && 'rotate-90')}
          aria-hidden
        />
      )}
      {icon}
      <span className={cn('min-w-0 flex-1 truncate', mono && 'font-mono')}>{label}</span>
      {count !== undefined && (
        <span className="shrink-0 text-2xs tabular-nums text-muted-foreground/75">{count}</span>
      )}
    </button>
  )
}

function MavenBranch({
  title,
  icon,
  count,
  branchKey,
  selectedKey,
  onSelect,
  children
}: {
  title: string
  icon: ReactNode
  count?: number
  branchKey: string
  selectedKey: string | null
  onSelect?: (key: string) => void
  children: ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <TreeRow
        open={open}
        ariaExpanded={open}
        selected={selectedKey === branchKey}
        icon={icon}
        label={title}
        count={count}
        onClick={() => {
          onSelect?.(branchKey)
          setOpen((value) => !value)
        }}
      />
      {open && <div className="ml-2.5 border-l border-border pl-1.5">{children}</div>}
    </div>
  )
}

function MavenCoordinates({
  values,
  icon: Icon
}: {
  values: string[]
  icon: typeof MavenArtifact
}): React.JSX.Element {
  const unique = Array.from(new Set(values))
  if (unique.length === 0) {
    return (
      <p className="px-2 py-1 text-2xs text-muted-foreground/80">
        <EmptyText />
      </p>
    )
  }
  return (
    <ul>
      {unique.map((value) => (
        <li
          key={value}
          title={value}
          className="flex h-6 items-center gap-1.5 rounded-md px-1.5 font-mono text-2xs text-muted-foreground"
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{value}</span>
        </li>
      ))}
    </ul>
  )
}

function EmptyText(): React.JSX.Element {
  const t = useTranslate()
  return <>{t('javaWorkspace.maven.notDeclared', 'Not declared in the POM')}</>
}

export function MavenModuleTree({
  module,
  canRun,
  onRun,
  defaultOpen = true,
  selectedKey = null,
  onSelect,
  depth = 0
}: {
  module: MavenModule
  canRun: boolean
  onRun: (goals: string, pom: string, alsoMake?: boolean) => void
  defaultOpen?: boolean
  selectedKey?: string | null
  onSelect?: (key: string) => void
  depth?: number
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(defaultOpen)
  const selected = selectedKey === module.pom
  const branchPrefix = `${module.pom}:branch:`
  const goalPrefix = `${module.pom}:goal:`
  const repositories = Array.from(new Set(module.repositories))
  return (
    <div data-maven-module={module.pom} data-maven-depth={depth}>
      <TreeRow
        open={open}
        ariaExpanded={open}
        ariaLabel={module.name}
        selected={selected}
        title={module.pom}
        icon={
          module.modules.length > 0 ? (
            <MavenProject className="size-4 shrink-0" aria-hidden />
          ) : (
            <MavenModuleIcon className="size-4 shrink-0" aria-hidden />
          )
        }
        label={module.name}
        count={module.packaging === 'pom' ? undefined : module.modules.length || undefined}
        onClick={() => {
          onSelect?.(module.pom)
          setOpen((value) => !value)
        }}
      />
      {open && (
        <div className="ml-2.5 border-l border-border pl-1">
          <MavenBranch
            title={t('javaWorkspace.maven.lifecycle', 'Lifecycle')}
            icon={<MavenLifecycle className="size-4 shrink-0" aria-hidden />}
            count={LIFECYCLE.length}
            branchKey={`${branchPrefix}lifecycle`}
            selectedKey={selectedKey}
            onSelect={onSelect}
          >
            <TreeRow
              selected={selectedKey === `${goalPrefix}package:dependencies`}
              icon={<MavenGoal className="size-3.5 shrink-0" aria-hidden />}
              label={t('javaWorkspace.maven.buildWithDependencies', 'Build with dependencies')}
              disabled={!canRun}
              onClick={() => {
                onSelect?.(`${goalPrefix}package:dependencies`)
                onRun('package', module.pom, true)
              }}
            />
            {LIFECYCLE.map((goal) => (
              <TreeRow
                key={goal}
                selected={selectedKey === `${goalPrefix}${goal}`}
                mono
                icon={<MavenPhase className="size-3.5 shrink-0" aria-hidden />}
                label={goal}
                ariaLabel={t('javaWorkspace.maven.runModuleGoal', 'Run {{goal}} in {{module}}', {
                  goal,
                  module: module.name
                })}
                disabled={!canRun}
                onClick={() => {
                  onSelect?.(`${goalPrefix}${goal}`)
                  onRun(goal, module.pom)
                }}
              />
            ))}
          </MavenBranch>
          <MavenBranch
            title={t('javaWorkspace.maven.plugins', 'Plugins')}
            icon={<MavenPlugin className="size-4 shrink-0" aria-hidden />}
            count={new Set(module.plugins).size}
            branchKey={`${branchPrefix}plugins`}
            selectedKey={selectedKey}
            onSelect={onSelect}
          >
            <MavenCoordinates icon={MavenPlugin} values={module.plugins} />
          </MavenBranch>
          <MavenBranch
            title={t('javaWorkspace.maven.dependencies', 'Dependencies')}
            icon={<MavenDependencies className="size-4 shrink-0" aria-hidden />}
            count={new Set(module.dependencies).size}
            branchKey={`${branchPrefix}dependencies`}
            selectedKey={selectedKey}
            onSelect={onSelect}
          >
            <MavenCoordinates icon={MavenArtifact} values={module.dependencies} />
          </MavenBranch>
          <MavenBranch
            title={t('javaWorkspace.maven.repositories', 'Repositories')}
            icon={<MavenRepositories className="size-4 shrink-0" aria-hidden />}
            count={repositories.length}
            branchKey={`${branchPrefix}repositories`}
            selectedKey={selectedKey}
            onSelect={onSelect}
          >
            <MavenCoordinates icon={MavenRepositories} values={repositories} />
          </MavenBranch>
          {module.modules.map((child) => (
            <MavenModuleTree
              key={child.pom}
              module={child}
              onRun={onRun}
              canRun={canRun}
              defaultOpen
              selectedKey={selectedKey}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}

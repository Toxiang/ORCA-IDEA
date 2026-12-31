import { CodeXml } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { openJavaProjectSettings } from '@/lib/java-workspace/project-settings'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { selectWorkspaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { supportsMavenToolWindows } from '../java-workspace/maven-tool-window-support'
import { useBotForWorkspace, useBotGroupForWorkspace } from '../bots/bot-workspace'

function openMaven(): void {
  appStoreActions.openProjectTool('maven')
}

export function WorkspaceDevelopmentModeSegment(): React.JSX.Element | null {
  const t = useTranslate()
  const java = useJavaWorkspace()
  const bot = useBotForWorkspace(java.worktreeId)
  const botGroup = useBotGroupForWorkspace(java.worktreeId)
  const isShown = useAppStoreFields(
    ['activeView', 'activeWorktreeId', 'activePendingCreationId', 'pendingWorktreeCreations'],
    (state) => java.worktreeId !== null && selectWorkspaceShown(state, java.worktreeId)
  )
  if (!supportsMavenToolWindows() || !java.supported || !isShown || bot || botGroup) {
    return null
  }
  const label = t('javaWorkspace.mode.label', 'Development mode')
  const generalLabel = t('javaWorkspace.mode.general', 'General')
  const currentLabel = java.config.mode === 'java' ? 'Java' : generalLabel
  const ariaLabel = t('javaWorkspace.mode.current', 'Development mode: {{mode}}', {
    mode: currentLabel
  })
  const hint = t('javaWorkspace.mode.tooltip', 'Development mode: {{mode}} (click to switch)', {
    mode: currentLabel
  })
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-workspace-dev-mode={java.config.mode}
              aria-label={ariaLabel}
              className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <CodeXml className="size-3.5" aria-hidden />
              <span
                aria-hidden
                data-workspace-dev-mode-dot=""
                className={
                  java.config.mode === 'java'
                    ? 'absolute right-0.5 top-0.5 size-1.5 rounded-full bg-primary'
                    : 'absolute right-0.5 top-0.5 size-1.5 rounded-full bg-muted-foreground/45'
                }
              />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {hint}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" side="top">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={java.config.mode}
          onValueChange={(mode) => {
            if (mode === 'java' || mode === 'general') {
              java.update({ mode })
              if (mode === 'java') {
                openMaven()
              }
            }
          }}
        >
          <DropdownMenuRadioItem value="general">{generalLabel}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="java">Java</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {java.config.mode === 'java' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openJavaProjectSettings(java.worktreeId, 'jdk')}>
              {t('javaWorkspace.sdk.project', 'Project JDK')} ·{' '}
              {java.model?.javaVersion || t('javaWorkspace.maven.notDetected', 'Not detected')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openJavaProjectSettings(java.worktreeId, 'maven')}>
              {t('javaWorkspace.settings.title', 'Maven settings')}{' '}
              {java.model?.toolchain?.mavenVersion}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openMaven}>
              {t('javaWorkspace.mode.openMaven', 'Open Maven')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

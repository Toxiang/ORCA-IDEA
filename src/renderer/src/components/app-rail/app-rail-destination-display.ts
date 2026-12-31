import {
  OrcaArtifactsIcon,
  OrcaAutomationsIcon,
  OrcaMobileIcon,
  OrcaPluginsIcon,
  OrcaSkillIcon,
  OrcaTasksIcon
} from '@/components/icons/OrcaSpecialIcons'
import type { Translate } from '@/i18n/use-translate'
import type { AppRailDestinationId } from './app-rail-layout'

export const appRailDestinationIcons = {
  tasks: OrcaTasksIcon,
  automations: OrcaAutomationsIcon,
  artifacts: OrcaArtifactsIcon,
  skills: OrcaSkillIcon,
  plugins: OrcaPluginsIcon,
  mobile: OrcaMobileIcon
} as const

export function appRailDestinationLabel(id: AppRailDestinationId, t: Translate): string {
  switch (id) {
    case 'tasks':
      return t('auto.components.sidebar.SidebarNav.fee535205b', 'Tasks')
    case 'automations':
      return t('auto.components.sidebar.SidebarNav.f323383e9a', 'Automations')
    case 'artifacts':
      return t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts')
    case 'skills':
      return t('auto.components.sidebar.SidebarNav.skills', 'Skills')
    case 'plugins':
      return t('auto.components.settings.PluginsSettingsSection.title', 'Plugins')
    case 'mobile':
      return t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile')
  }
}

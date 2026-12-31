import { FOLDER_BACK, orcaProjectMarks } from '../../../../shared/theme/orca-project-marks'
import type { ReactNode, SVGProps } from 'react'

export type OrcaSpecialIconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  size?: number | string
}

function OrcaSpecialSvg({
  size = '1em',
  children,
  ...props
}: OrcaSpecialIconProps & { children: ReactNode }): React.JSX.Element {
  const labelled = props['aria-label'] !== undefined || props['aria-labelledby'] !== undefined
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      focusable="false"
      aria-hidden={labelled ? undefined : true}
      {...props}
    >
      {children}
    </svg>
  )
}

/** The default project/repository mark when no custom mark is chosen. */
export function OrcaProjectIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path fill="currentColor" fillOpacity=".35" d={FOLDER_BACK} />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d={orcaProjectMarks.OrcaProject}
      />
    </OrcaSpecialSvg>
  )
}

/** Git repository mark: a project folder with repository shelves. */
export function OrcaRepositoryIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path fill="currentColor" fillOpacity=".35" d={FOLDER_BACK} />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d={orcaProjectMarks.OrcaRepository}
      />
    </OrcaSpecialSvg>
  )
}

/** Folder-project / workspace mark with split panes. */
export function OrcaWorkspaceIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path fill="currentColor" fillOpacity=".35" d={FOLDER_BACK} />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d={orcaProjectMarks.OrcaWorkspace}
      />
    </OrcaSpecialSvg>
  )
}

/** Orca skill mark: hexagonal badge with a spark. */
export function OrcaSkillIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5 20.6 7.2v9.6L12 21.5 3.4 16.8V7.2L12 2.5Zm0 5.2-1.3 3.1-3.1 1.2 3.1 1.2 1.3 3.1 1.3-3.1 3.1-1.2-3.1-1.2L12 7.7Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Orca side-chat mark: a split conversation bubble. */
export function OrcaSideChatIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".4"
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3h7A2.5 2.5 0 0 1 16 5.5v5A2.5 2.5 0 0 1 13.5 13H9l-3.5 2.5V13H6.5A2.5 2.5 0 0 1 4 10.5v-5Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9.5 10.5A2.5 2.5 0 0 1 12 8h5.5A2.5 2.5 0 0 1 20 10.5v4A2.5 2.5 0 0 1 17.5 17H16v2.5L12.5 17H12a2.5 2.5 0 0 1-2.5-2.5v-4ZM12 10.5h1.2v5H12v-5ZM14.4 10.5H18V12h-3.6v-1.5ZM14.4 12.8H18v1.5h-3.6v-1.5Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Fallback mark for Orca agent references when no agent logo is known. */
export function OrcaAgentReferenceIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".35"
        d="M12 2.5A7.5 7.5 0 0 1 19.5 10c0 2.2-1 4.2-2.6 5.5v4.2c0 .7-.6 1.3-1.3 1.3H8.4c-.7 0-1.3-.6-1.3-1.3v-4.2A7.4 7.4 0 0 1 4.5 10 7.5 7.5 0 0 1 12 2.5Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 6.5A3.5 3.5 0 0 1 15.5 10v.6l1.5-1v2l-1.5.5A3.5 3.5 0 0 1 12 15a3.5 3.5 0 0 1-3.5-2.9L7 11.6v-2l1.5 1V10A3.5 3.5 0 0 1 12 6.5Zm-1.4 3.7a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Zm2.8 0a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Orca bot-folder mark: a folder with the bot face. */
export function OrcaBotFolderIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path fill="currentColor" fillOpacity=".35" d={FOLDER_BACK} />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d={orcaProjectMarks.OrcaBotFolder}
      />
    </OrcaSpecialSvg>
  )
}

/** Orca Tasks page mark. */
export function OrcaTasksIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9 3h6a1 1 0 0 1 1 1v1h1.5A2.5 2.5 0 0 1 20 7.5v12A2.5 2.5 0 0 1 17.5 22h-11A2.5 2.5 0 0 1 4 19.5v-12A2.5 2.5 0 0 1 6.5 5H8V4a1 1 0 0 1 1-1Zm-1.4 8.1 2 2 4.6-4.6 1.3 1.3-5.9 5.9-3.3-3.3 1.3-1.3Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Orca Automations page mark. */
export function OrcaAutomationsIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".45"
        d="M12 3a8.5 8.5 0 0 0-7.2 4H3v5h5V7H6.8A6.5 6.5 0 0 1 18.2 9h2A8.5 8.5 0 0 0 12 3Z"
      />
      <path
        fill="currentColor"
        d="M21 12a8.5 8.5 0 0 1-14.2 6.2H9v-2H4v5h2v-1.4A8.5 8.5 0 0 0 21 12h-2Z"
      />
      <path fill="currentColor" d="m12.9 7-4.1 5.7h3L10.9 17l4.4-6h-3.1L12.9 7Z" />
    </OrcaSpecialSvg>
  )
}

/** Orca Artifacts page mark. */
export function OrcaArtifactsIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".35"
        d="M5 5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18.5v-13Z"
      />
      <path fill="currentColor" d="M8 7h8v2H8V7Zm0 4h8v2H8v-2Zm0 4h5v2H8v-2Z" />
    </OrcaSpecialSvg>
  )
}

/** Orca Plugins page mark. */
export function OrcaPluginsIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5 7.5A2.5 2.5 0 0 1 7.5 5H12V3h3v2h1.5A2.5 2.5 0 0 1 19 7.5V10h2v4h-2v2.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 16.5V12h2V7.5ZM9.5 11v4h5v-4h-5Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Orca Mobile page mark. */
export function OrcaMobileIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7 3.5A2.5 2.5 0 0 1 9.5 1h5A2.5 2.5 0 0 1 17 3.5v17a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 20.5v-17ZM9 5v13h6V5H9Zm2.1 5.4c1.2-1.3 2.7-1.7 4.2-1.1l.8-.6-.2 1.2c.4.3.6.7.8 1.1-.8-.2-1.5-.1-2.1.3-.9.5-1.9.4-2.6-.1l-.6.3-.4-.6.1-.5Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Automation trigger marks for native chat rows and authoring. */
export function OrcaTriggerScheduleIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <rect x="4" y="5" width="16" height="16" rx="3" fill="currentColor" fillOpacity=".35" />
      <path fill="currentColor" d="M4 9h16v1.6H4zM8 3h2v4H8zM14 3h2v4h-2z" />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 10.2a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6Zm.8 1.8h-1.4v3.4l2.6 1.5.7-1.2-1.9-1.1v-2.6Z"
      />
    </OrcaSpecialSvg>
  )
}

export function OrcaTriggerWebhookIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        d="M12 5v6M7.4 7.4l3.9 3.9M16.6 7.4l-3.9 3.9M5 17h14"
      />
      <circle cx="12" cy="4" r="2" fill="currentColor" />
      <circle cx="5" cy="17" r="2" fill="currentColor" />
      <circle cx="19" cy="17" r="2" fill="currentColor" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </OrcaSpecialSvg>
  )
}

export function OrcaTriggerDeadlineIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6 3h12v2h-1.5v3.2c0 1.7-.8 3.2-2.1 4.2l-.9.6.9.6c1.3 1 2.1 2.5 2.1 4.2V19H18v2H6v-2h1.5v-1.2c0-1.7.8-3.2 2.1-4.2l.9-.6-.9-.6A5.2 5.2 0 0 1 7.5 8.2V5H6V3Zm3.5 2v3.2c0 .8.3 1.5.9 2l1.6 1.1 1.6-1.1c.6-.5.9-1.2.9-2V5h-5Zm0 14h5v-1.2c0-.8-.3-1.5-.9-2L12 15.7l-1.6 1.1c-.6.5-.9 1.2-.9 2V19Z"
      />
    </OrcaSpecialSvg>
  )
}

export function OrcaTriggerManualIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" fillOpacity=".35" />
      <path fill="currentColor" d="M10 8.2v7.6l6-3.8-6-3.8Z" />
    </OrcaSpecialSvg>
  )
}

export function OrcaTriggerEventIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path fill="currentColor" d="M13.2 2 5 13h5l-1.2 9L19 10h-5.2L13.2 2Z" />
    </OrcaSpecialSvg>
  )
}

/** Workspace board mark. */
export function OrcaWorkspaceBoardIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3" fill="currentColor" fillOpacity=".3" />
      <path fill="currentColor" d="M6.5 7.5h3v9h-3zM10.8 7.5h3v6h-3zM15.1 7.5h2.4v4h-2.4z" />
    </OrcaSpecialSvg>
  )
}

/** Locate current workspace mark. */
export function OrcaLocateWorkspaceIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path fill="currentColor" d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4z" />
    </OrcaSpecialSvg>
  )
}

/** Native chat plan-mode chip mark. */
export function OrcaPlanModeIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".35"
        d="M5 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4Z"
      />
      <path
        fill="currentColor"
        d="M8 7h8v2H8V7Zm0 4h3v2H8v-2Zm5 0h3v2h-3v-2Zm-5 4h3v2H8v-2Zm5 0h3v2h-3v-2Z"
      />
    </OrcaSpecialSvg>
  )
}

/** Native chat goal-mode chip mark. */
export function OrcaGoalModeIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm0 3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z"
      />
      <circle cx="12" cy="12" r="3.2" fill="currentColor" />
    </OrcaSpecialSvg>
  )
}

/** Native chat settings mark. */
export function OrcaChatSettingsIcon(props: OrcaSpecialIconProps): React.JSX.Element {
  return (
    <OrcaSpecialSvg {...props}>
      <path
        fill="currentColor"
        fillOpacity=".35"
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H11l-4 3v-3H6.5A2.5 2.5 0 0 1 4 13.5v-8Z"
      />
      <path fill="currentColor" d="M7 6.5h10v1.8H7V6.5Zm0 3h6v1.8H7V9.5Zm0 3h8v1.8H7v-1.8Z" />
    </OrcaSpecialSvg>
  )
}

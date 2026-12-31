import type { ComponentType } from 'react'
import { BotAppBrandMark } from '@/components/bots/apps/BotAppBrandLogo'
import {
  OrcaTriggerDeadlineIcon,
  OrcaTriggerEventIcon,
  OrcaTriggerManualIcon,
  OrcaTriggerScheduleIcon,
  OrcaTriggerWebhookIcon
} from '@/components/icons/OrcaSpecialIcons'
import type { AutomationRowMark } from '../../../../../shared/automations/automation-chat-row'

// Connectors draw their own logo; the rest a plain mark.
const PLAIN: Record<AutomationRowMark, ComponentType<{ className?: string }> | null> = {
  github: null,
  slack: null,
  linear: null,
  google: null,
  schedule: OrcaTriggerScheduleIcon,
  webhook: OrcaTriggerWebhookIcon,
  deadline: OrcaTriggerDeadlineIcon,
  manual: OrcaTriggerManualIcon,
  event: OrcaTriggerEventIcon
}

/** An automation row's icon slot: the connector that starts it, else a plain mark. */
export function NativeChatAutomationMark({ mark }: { mark: AutomationRowMark }): React.JSX.Element {
  const className = 'size-3.5'
  const Icon = PLAIN[mark]
  return Icon ? <Icon className={className} /> : <BotAppBrandMark id={mark} className={className} />
}

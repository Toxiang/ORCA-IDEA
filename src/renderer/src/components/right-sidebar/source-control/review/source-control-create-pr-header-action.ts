import type { Translate } from '@/i18n/use-translate'
import type { PrimaryAction } from './source-control-primary-action-types'
import { resolveCreatePrHeaderAction } from './primary-create-pr-intent-action'

type CreatePrHeaderInputs = Parameters<typeof resolveCreatePrHeaderAction>[0]

export function buildCreatePrHeaderAction(
  args: CreatePrHeaderInputs & {
    hasSuppressedGitHubPRState: boolean
    prGenerating: boolean
    isCreatingPr: boolean
    hostedReviewReviewLabel: string
    isAbortingOperation: boolean
  },
  t: Translate
): PrimaryAction | null {
  if (args.hasSuppressedGitHubPRState) {
    return null
  }
  const action = resolveCreatePrHeaderAction(
    { ...args, isRemoteOperationActive: args.isRemoteOperationActive || args.isAbortingOperation },
    t
  )
  if ((args.prGenerating || args.isCreatingPr) && action?.kind === 'create_pr') {
    return {
      ...action,
      title: args.prGenerating
        ? t(
            'auto.components.right.sidebar.SourceControl.createPrIntentGeneratingDetails',
            'Generating review details…'
          )
        : t('auto.components.right.sidebar.SourceControl.fe5bd1a610', 'Creating {{value0}}...', {
            value0: args.hostedReviewReviewLabel
          }),
      disabled: true
    }
  }
  return action
}

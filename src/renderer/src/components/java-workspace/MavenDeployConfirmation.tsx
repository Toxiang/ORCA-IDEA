import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'

export function includesMavenDeploy(command: string): boolean {
  return command.split(/\s+/).some((token) => {
    const goal = token
      .replace(/^["']|["']$/g, '')
      .split(':')
      .at(-1)
    return goal === 'deploy' || goal === 'deploy-file' || goal === 'site-deploy'
  })
}

export function MavenDeployConfirmation({
  command,
  onCancel,
  onConfirm
}: {
  command: string
  onCancel: () => void
  onConfirm: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('javaWorkspace.deploy.title', 'Confirm Maven deployment')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaWorkspace.deploy.description',
              'This command can publish artifacts to a configured remote repository.'
            )}
          </DialogDescription>
        </DialogHeader>
        <code className="break-all rounded-md border border-border px-3 py-2 text-xs">
          {command}
        </code>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('javaWorkspace.action.cancel', 'Cancel')}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {t('javaWorkspace.deploy.confirm', 'Run deployment')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

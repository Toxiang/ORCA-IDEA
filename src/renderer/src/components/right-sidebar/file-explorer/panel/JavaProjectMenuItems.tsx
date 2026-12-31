import { Coffee, FileCode2, RefreshCw, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { openJavaProjectSettings } from '@/lib/java-workspace/project-settings'
import { setJavaMetadataVisible, useJavaExplorerOptions } from '../tree/use-java-explorer-options'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  relativePathInsideRoot,
  resolveRuntimePath
} from '../../../../../../shared/file-access/cross-platform-path'

export function JavaProjectMenuItems({
  worktreeId
}: {
  worktreeId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const { java, showJavaMetadata } = useJavaExplorerOptions(worktreeId)
  const host = useAppStoreKey('activeWorkspaceExecutionHostId')
  if (showJavaMetadata === undefined) {
    return null
  }
  const roots = java.model?.roots ?? []
  async function openPom(pom: string): Promise<void> {
    const filePath = resolveRuntimePath(java.projectRoot, pom)
    const relativePath = relativePathInsideRoot(java.projectRoot, filePath)
    if (!relativePath) {
      return
    }
    try {
      await appStoreActions.openFile(
        { worktreeId, filePath, relativePath, mode: 'edit', language: 'xml' },
        {
          executionHostId: host ?? undefined,
          suppressActiveRuntimeFallback: true,
          requireSelectionForResult: true,
          focusEditor: true,
          preview: false
        }
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }
  const pomItem = ({ pom }: { pom: string }): React.JSX.Element => (
    <DropdownMenuItem key={pom} title={pom} onSelect={() => void openPom(pom)}>
      <FileCode2 aria-hidden />
      <span className="max-w-64 truncate">
        {roots.length > 1 ? pom : t('javaWorkspace.explorer.openPom', 'Open {{pom}}', { pom })}
      </span>
    </DropdownMenuItem>
  )
  return (
    <>
      <DropdownMenuItem onSelect={() => openJavaProjectSettings(worktreeId, 'jdk')}>
        <Coffee aria-hidden />
        {t('javaWorkspace.explorer.projectJdk', 'Project JDK…')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openJavaProjectSettings(worktreeId, 'maven')}>
        <Settings2 aria-hidden />
        {t('javaWorkspace.settings.title', 'Maven settings')}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={java.loading} onSelect={() => void java.refresh()}>
        <RefreshCw aria-hidden />
        {t('javaWorkspace.maven.refresh', 'Refresh Maven projects')}
      </DropdownMenuItem>
      {roots.length > 1 ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <FileCode2 aria-hidden />
            {t('javaWorkspace.explorer.openPom', 'Open {{pom}}', { pom: 'pom.xml' })}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>{roots.map(pomItem)}</DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : (
        roots.map(pomItem)
      )}
      <DropdownMenuCheckboxItem
        data-explorer-show-java-metadata=""
        checked={showJavaMetadata}
        onCheckedChange={(checked) => setJavaMetadataVisible(worktreeId, checked)}
      >
        {t('javaWorkspace.explorer.showMetadata', 'Show Eclipse and JDT LS files')}
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
    </>
  )
}

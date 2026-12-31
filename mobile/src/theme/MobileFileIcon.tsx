import { MobileSvgIcon } from './MobileSvgIcon'
import { BUILTIN_IDEA_ICON_THEME as theme } from '../../../src/shared/theme/builtin-idea-icons'
import {
  getPluginFileTypeIconIndex,
  getPluginFolderIconIndex
} from '../../../src/shared/theme/file-icon-index'

type Props = { path: string; size: number; folderOpen?: boolean }

export function MobileFileIcon({ path, size, folderOpen }: Props) {
  const index =
    folderOpen === undefined
      ? getPluginFileTypeIconIndex(theme, path)
      : getPluginFolderIconIndex(theme, path, folderOpen)
  const xml = theme.svgs[index ?? theme.icons.file ?? 0]
  return <MobileSvgIcon xml={xml} size={size} />
}

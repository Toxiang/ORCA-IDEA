import type { PluginIconThemeRegistration } from '../plugins/artifacts/plugin-icon-theme-artifact'
import rawIcons from './builtin-idea-icons.json'
import {
  BUILTIN_ORCA_FILE_EXTENSIONS,
  BUILTIN_ORCA_FILE_NAMES,
  BUILTIN_ORCA_FOLDER_NAMES,
  BUILTIN_ORCA_FOLDER_NAMES_EXPANDED,
  BUILTIN_ORCA_ICON_SVGS
} from './builtin-orca-icons'

const baseIcons = rawIcons as unknown as PluginIconThemeRegistration
const baseIndexOffset = baseIcons.svgs.length

function appendOrcaIconIndexes(
  base: Record<string, number>,
  extra: Readonly<Record<string, number>>
): Record<string, number> {
  const next: Record<string, number> = { ...base }
  for (const [key, index] of Object.entries(extra)) {
    if (!Object.hasOwn(base, key)) {
      next[key] = index + baseIndexOffset
    }
  }
  return next
}

/** The user's Atom Material Icons plus ORCA-specific file, folder and project marks, independent of plugins. */
export const BUILTIN_IDEA_ICON_THEME: PluginIconThemeRegistration = {
  ...baseIcons,
  svgs: [...baseIcons.svgs, ...BUILTIN_ORCA_ICON_SVGS],
  fileNames: appendOrcaIconIndexes(baseIcons.fileNames, BUILTIN_ORCA_FILE_NAMES),
  fileExtensions: appendOrcaIconIndexes(baseIcons.fileExtensions, BUILTIN_ORCA_FILE_EXTENSIONS),
  folderNames: appendOrcaIconIndexes(baseIcons.folderNames, BUILTIN_ORCA_FOLDER_NAMES),
  folderNamesExpanded: appendOrcaIconIndexes(
    baseIcons.folderNamesExpanded,
    BUILTIN_ORCA_FOLDER_NAMES_EXPANDED
  )
}

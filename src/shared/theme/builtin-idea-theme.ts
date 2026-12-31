import type { GlobalSettings } from '../settings/global-settings-types'
import {
  parsePluginAppThemeArtifact,
  type PluginThemeRegistration
} from '../plugins/artifacts/plugin-theme-artifact'
import {
  BUNDLED_IDEA_ICON_THEME_ID,
  BUNDLED_IDEA_THEME_ID,
  BUNDLED_IDEA_THEME_PLUGIN_KEY
} from '../plugins/catalog/bundled-plugin-identity'
import rawTheme from './builtin-idea-theme.json'
import { BUILTIN_IDEA_TERMINAL_THEME_NAME } from './builtin-idea-terminal'

export const BUILTIN_IDEA_THEME_LABEL = 'Gradianto Deep Ocean'
export const BUILTIN_IDEA_ICON_THEME_LABEL = 'Atom Material Icons'

const themeArtifact = parsePluginAppThemeArtifact(JSON.stringify(rawTheme))

/** The user's IDEA-Theme (Gradianto Deep Ocean) bundled into the renderer, independent of plugins. */
export const BUILTIN_IDEA_APP_THEME: PluginThemeRegistration = {
  base: themeArtifact.base,
  tokens: themeArtifact.tokens,
  ...(themeArtifact.tokenColors ? { tokenColors: themeArtifact.tokenColors } : {}),
  id: BUNDLED_IDEA_THEME_ID,
  pluginKey: BUNDLED_IDEA_THEME_PLUGIN_KEY,
  pluginName: 'IDEA-Theme',
  label: BUILTIN_IDEA_THEME_LABEL,
  revision: 'builtin-gradianto-deep-ocean-v1'
}

/** Forces the sole built-in appearance for both fresh installs and saved legacy profiles. */
export function forceBuiltInAppearanceSettings<T extends Partial<GlobalSettings>>(settings: T): T {
  return {
    ...settings,
    theme: 'dark',
    pluginAppTheme: null,
    pluginAppThemeDark: BUNDLED_IDEA_THEME_ID,
    pluginAppThemeLight: BUNDLED_IDEA_THEME_ID,
    editorThemeDark: null,
    editorThemeLight: null,
    pluginIconTheme: BUNDLED_IDEA_ICON_THEME_ID,
    terminalThemeDark: BUILTIN_IDEA_TERMINAL_THEME_NAME,
    terminalThemeLight: BUILTIN_IDEA_TERMINAL_THEME_NAME,
    terminalUseSeparateLightTheme: false,
    terminalColorOverrides: undefined,
    terminalColorOverridesLight: undefined,
    terminalDividerColorDark: '#3f3f46',
    terminalDividerColorLight: '#d4d4d8',
    terminalPluginPalettes: []
  }
}

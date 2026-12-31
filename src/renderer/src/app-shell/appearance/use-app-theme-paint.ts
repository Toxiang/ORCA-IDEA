import { useEffect, useRef, type RefObject } from 'react'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { PluginThemeRegistration } from '../../../../shared/plugins/artifacts/plugin-theme-artifact'
import { BUILTIN_IDEA_APP_THEME } from '../../../../shared/theme/builtin-idea-theme'
import { usePluginIconThemeActivation } from '../../store/plugins/appearance/plugin-icon-themes'
import { applyDocumentTheme, applyPluginAppTheme } from './document-theme'
import { syncTitleBarOverlayColors } from '../chrome/sync-title-bar-overlay-colors'
import type { TerminalAppTheme } from './terminal-app-theme'

export type AppThemePaintState = {
  theme: GlobalSettings['theme'] | undefined
  dark: boolean
  requestedDark: boolean
  appTheme: TerminalAppTheme | PluginThemeRegistration | null
  pluginTheme: PluginThemeRegistration | null
  pluginThemes: PluginThemeRegistration[]
  pluginThemesLoaded: boolean
  ready: boolean
  /** The tokens the app theme painted, after its contrast check. */
  appPainted: RefObject<Readonly<Record<string, string>>>
}

/** Paints the bundled IDEA theme in dark mode; no system-following or selectable themes. */
export function useAppThemePaint(): AppThemePaintState {
  usePluginIconThemeActivation()
  const appPainted = useRef<Readonly<Record<string, string>>>({})

  useEffect(() => {
    applyDocumentTheme('dark')
    syncTitleBarOverlayColors()
    appPainted.current = applyPluginAppTheme(BUILTIN_IDEA_APP_THEME)
    syncTitleBarOverlayColors()
  }, [])

  return {
    theme: 'dark',
    dark: true,
    requestedDark: true,
    appTheme: BUILTIN_IDEA_APP_THEME,
    pluginTheme: null,
    pluginThemes: [BUILTIN_IDEA_APP_THEME],
    pluginThemesLoaded: true,
    ready: true,
    appPainted
  }
}

/** First paint of a pop-out window: the bundled IDEA theme, regardless of saved settings. */
export function applyStartupAppTheme(_settings: GlobalSettings | null): void {
  applyDocumentTheme('dark', { disableTransitions: false })
  applyPluginAppTheme(BUILTIN_IDEA_APP_THEME)
}

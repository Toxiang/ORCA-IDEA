import type { RuntimeMobileTerminalTheme } from '../../../../src/shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'
import palette from '../../../../src/shared/theme/builtin-idea-terminal.json'

export const DEFAULT_TERMINAL_THEME: RuntimeMobileTerminalTheme['theme'] = palette.terminal

export const MOBILE_TERMINAL_CARET_OPTIONS = {
  cursorBlink: false,
  cursorStyle: 'bar',
  showCursorImmediately: true,
  cursorInactiveStyle: 'block'
} as const

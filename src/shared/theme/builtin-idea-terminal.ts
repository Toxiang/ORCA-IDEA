import type { ITheme } from '@xterm/xterm'
import raw from './builtin-idea-terminal.json'

export const BUILTIN_IDEA_TERMINAL_THEME_NAME = 'Gradianto Deep Ocean'
/** IDEA-Theme terminal palette, bundled for desktop and web terminals independent of plugins. */
export const BUILTIN_IDEA_TERMINAL_THEME: ITheme = { ...raw.terminal }

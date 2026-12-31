import type { BrowserWindow } from 'electron'
import type { ThemedAppMenuGroup, ThemedAppMenuItem } from '../../shared/ui-chrome/themed-app-menu'

type MenuTemplateItem = Electron.MenuItemConstructorOptions

function assignIds(items: MenuTemplateItem[], prefix: string): void {
  items.forEach((item, index) => {
    if (item.type === 'separator') {
      return
    }
    if (!item.id) {
      item.id = `${prefix}.${index}`
    }
    if (Array.isArray(item.submenu)) {
      assignIds(item.submenu, item.id)
    }
  })
}

/** Give every built menu that outlives the current snapshot invocation a stable id. */
export function assignThemedAppMenuItemIds(items: MenuTemplateItem[]): void {
  assignIds(items, 'app-menu')
}

const KEY_LABELS: Record<string, string> = {
  Plus: '+',
  numadd: 'Num +',
  Minus: '-',
  numsub: 'Num -',
  Return: 'Enter',
  Esc: 'Esc',
  Escape: 'Esc',
  Left: '←',
  Right: '→',
  Up: '↑',
  Down: '↓'
}

function modifierLabel(token: string, platform: NodeJS.Platform): string {
  const isMac = platform === 'darwin'
  const isWindows = platform === 'win32'
  switch (token) {
    case 'CmdOrCtrl':
    case 'CommandOrControl':
      return isMac ? '⌘' : 'Ctrl'
    case 'Command':
    case 'Cmd':
      return isMac ? '⌘' : isWindows ? 'Win' : 'Super'
    case 'Super':
    case 'Meta':
      return isMac ? '⌘' : isWindows ? 'Win' : 'Super'
    case 'Ctrl':
    case 'Control':
      return isMac ? '⌃' : 'Ctrl'
    case 'Alt':
    case 'Option':
      return isMac ? '⌥' : 'Alt'
    case 'Shift':
      return isMac ? '⇧' : 'Shift'
    default:
      return token
  }
}

export function formatThemedAppMenuAccelerator(
  accelerator: string | null | undefined,
  platform: NodeJS.Platform
): string | undefined {
  if (!accelerator) {
    return undefined
  }
  const tokens = accelerator
    .split('+')
    .map((token) => token.trim())
    .filter(Boolean)
  if (tokens.length === 0) {
    return undefined
  }
  const key = tokens.pop() as string
  const modifiers = tokens.map((token) => modifierLabel(token, platform))
  const keyLabel = KEY_LABELS[key] ?? key
  return platform === 'darwin'
    ? [...modifiers, keyLabel].join('')
    : [...modifiers, keyLabel].join('+')
}

function splitMenuLabel(
  rawLabel: string,
  accelerator: string | null,
  platform: NodeJS.Platform
): { label: string; shortcut?: string } {
  const tabIndex = rawLabel.indexOf('\t')
  if (tabIndex !== -1) {
    const label = rawLabel.slice(0, tabIndex).trim()
    const hint = rawLabel.slice(tabIndex + 1).trim()
    const shortcut = hint || formatThemedAppMenuAccelerator(accelerator, platform)
    return shortcut ? { label, shortcut } : { label }
  }
  const label = rawLabel.trim()
  const shortcut = formatThemedAppMenuAccelerator(accelerator, platform)
  return shortcut ? { label, shortcut } : { label }
}

function serializeItems(
  items: readonly Electron.MenuItem[],
  platform: NodeJS.Platform
): ThemedAppMenuItem[] {
  const result: ThemedAppMenuItem[] = []
  let separatorPending = false
  const flushSeparator = (): void => {
    if (separatorPending && result.length > 0 && result.at(-1)?.kind !== 'separator') {
      result.push({ kind: 'separator' })
    }
    separatorPending = false
  }
  for (const item of items) {
    if (!item.visible) {
      continue
    }
    if (item.type === 'separator') {
      separatorPending = true
      continue
    }
    if (item.type === 'header' || item.type === 'palette' || !item.id) {
      continue
    }
    const { label, shortcut } = splitMenuLabel(item.label ?? '', item.accelerator, platform)
    if (!label) {
      continue
    }
    if (item.submenu) {
      const children = serializeItems(item.submenu.items, platform)
      if (children.length === 0) {
        continue
      }
      flushSeparator()
      result.push({
        kind: 'submenu',
        id: item.id,
        label,
        ...(shortcut ? { shortcut } : {}),
        enabled: item.enabled !== false,
        children
      })
      continue
    }
    const kind = item.type === 'checkbox' ? 'checkbox' : item.type === 'radio' ? 'radio' : 'item'
    flushSeparator()
    result.push({
      kind,
      id: item.id,
      label,
      ...(shortcut ? { shortcut } : {}),
      enabled: item.enabled !== false,
      ...(kind === 'checkbox' || kind === 'radio' ? { checked: item.checked === true } : {})
    })
  }
  return result
}

export function buildThemedAppMenuSnapshot(
  menu: Electron.Menu | null | undefined,
  platform: NodeJS.Platform = process.platform
): { groups: ThemedAppMenuGroup[] } {
  if (!menu) {
    return { groups: [] }
  }
  const groups: ThemedAppMenuGroup[] = []
  for (const top of menu.items) {
    if (!top.visible || !top.submenu || !top.id) {
      continue
    }
    const label = splitMenuLabel(top.label ?? '', null, platform).label
    const items = serializeItems(top.submenu.items, platform)
    if (!label || items.length === 0) {
      continue
    }
    groups.push({ id: top.id, label, items })
  }
  return { groups }
}

export function invokeThemedAppMenuItem(
  menu: Electron.Menu | null | undefined,
  id: unknown,
  sourceWindow: BrowserWindow
): boolean {
  if (!menu || typeof id !== 'string' || id.length === 0 || id.length > 200) {
    return false
  }
  const item = menu.getMenuItemById(id)
  if (!item || item.visible === false || item.enabled === false) {
    return false
  }
  if (item.type === 'separator' || item.type === 'submenu' || item.submenu) {
    return false
  }
  if (typeof item.click !== 'function') {
    return false
  }
  try {
    item.click({ triggeredByAccelerator: false }, sourceWindow, sourceWindow.webContents)
    return true
  } catch (error) {
    console.warn('[menu] failed to invoke item', id, error)
    return false
  }
}

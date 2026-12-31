export type ThemedAppMenuLeafKind = 'item' | 'checkbox' | 'radio'

export type ThemedAppMenuLeafItem = {
  kind: ThemedAppMenuLeafKind
  id: string
  label: string
  shortcut?: string
  enabled: boolean
  checked?: boolean
}

export type ThemedAppMenuSubmenuItem = {
  kind: 'submenu'
  id: string
  label: string
  shortcut?: string
  enabled: boolean
  children: ThemedAppMenuItem[]
}

export type ThemedAppMenuItem =
  | { kind: 'separator' }
  | ThemedAppMenuLeafItem
  | ThemedAppMenuSubmenuItem

export type ThemedAppMenuGroup = {
  id: string
  label: string
  items: ThemedAppMenuItem[]
}

export type ThemedAppMenuSnapshot = {
  groups: ThemedAppMenuGroup[]
}

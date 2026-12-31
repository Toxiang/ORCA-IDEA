import React from 'react'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import type {
  ThemedAppMenuLeafItem,
  ThemedAppMenuItem,
  ThemedAppMenuSubmenuItem
} from '../../../../shared/ui-chrome/themed-app-menu'

type InvokeMenuItem = (id: string) => void

function LeafContent({ item }: { item: ThemedAppMenuLeafItem }): React.JSX.Element {
  return (
    <>
      <span className="min-w-0 truncate">{item.label}</span>
      {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
    </>
  )
}

function LeafMenuItem({
  item,
  onInvoke
}: {
  item: ThemedAppMenuLeafItem
  onInvoke: InvokeMenuItem
}): React.JSX.Element {
  if (item.kind === 'checkbox') {
    return (
      <DropdownMenuCheckboxItem
        data-app-menu-item-id={item.id}
        checked={item.checked === true}
        disabled={!item.enabled}
        onSelect={() => onInvoke(item.id)}
      >
        <LeafContent item={item} />
      </DropdownMenuCheckboxItem>
    )
  }
  if (item.kind === 'radio') {
    return (
      <DropdownMenuRadioItem
        data-app-menu-item-id={item.id}
        value={item.id}
        disabled={!item.enabled}
        onSelect={() => onInvoke(item.id)}
      >
        <LeafContent item={item} />
      </DropdownMenuRadioItem>
    )
  }
  return (
    <DropdownMenuItem
      data-app-menu-item-id={item.id}
      disabled={!item.enabled}
      onSelect={() => onInvoke(item.id)}
    >
      <LeafContent item={item} />
    </DropdownMenuItem>
  )
}

function SubmenuItem({
  item,
  onInvoke
}: {
  item: ThemedAppMenuSubmenuItem
  onInvoke: InvokeMenuItem
}): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger data-app-menu-item-id={item.id} disabled={!item.enabled}>
        <span className="min-w-0 truncate">{item.label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-[12rem] max-w-[min(22rem,calc(100vw-1rem))]">
        <ThemedAppMenuItems items={item.children} onInvoke={onInvoke} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export function ThemedAppMenuItems({
  items,
  onInvoke
}: {
  items: readonly ThemedAppMenuItem[]
  onInvoke: InvokeMenuItem
}): React.JSX.Element {
  const nodes: React.ReactNode[] = []
  let index = 0
  while (index < items.length) {
    const item = items[index]
    if (item.kind === 'separator') {
      nodes.push(<DropdownMenuSeparator key={`separator-${index}`} />)
      index += 1
      continue
    }
    if (item.kind === 'radio') {
      const run: ThemedAppMenuLeafItem[] = []
      let cursor = index
      while (cursor < items.length && items[cursor].kind === 'radio') {
        run.push(items[cursor] as ThemedAppMenuLeafItem)
        cursor += 1
      }
      const checked = run.find((entry) => entry.checked === true)
      nodes.push(
        <DropdownMenuRadioGroup key={`radio-${run[0].id}`} value={checked?.id ?? ''}>
          {run.map((entry) => (
            <LeafMenuItem key={entry.id} item={entry} onInvoke={onInvoke} />
          ))}
        </DropdownMenuRadioGroup>
      )
      index = cursor
      continue
    }
    if (item.kind === 'submenu') {
      nodes.push(<SubmenuItem key={item.id} item={item} onInvoke={onInvoke} />)
    } else {
      nodes.push(<LeafMenuItem key={item.id} item={item} onInvoke={onInvoke} />)
    }
    index += 1
  }
  return <>{nodes}</>
}

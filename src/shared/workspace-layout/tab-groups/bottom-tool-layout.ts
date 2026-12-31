import type { TabGroupLayoutNode } from './tab-types'

export const BOTTOM_TOOL_GROUP_PREFIX = 'workspace-bottom-tools:'
export const BOTTOM_TOOL_TOP_RATIO = 0.7

export function isBottomToolGroupId(id: string): boolean {
  return id.startsWith(BOTTOM_TOOL_GROUP_PREFIX)
}

export function bottomToolLeaf(layout: TabGroupLayoutNode) {
  return layout.type === 'split' &&
    layout.direction === 'vertical' &&
    layout.second.type === 'leaf' &&
    isBottomToolGroupId(layout.second.groupId)
    ? layout.second
    : null
}

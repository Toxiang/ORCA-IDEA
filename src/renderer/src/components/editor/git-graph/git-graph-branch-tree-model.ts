import type { GitHistoryItemRef } from '../../../../../shared/git/history/git-history-types'
import {
  includesComposedSearchText,
  toComposedSearchQuery
} from '../../../../../shared/quick-open/quick-open-path-search'

export type GitGraphBranchNode =
  | { kind: 'branch'; id: string; label: string; ref: GitHistoryItemRef }
  | { kind: 'folder'; id: string; label: string; children: GitGraphBranchNode[] }

export type GitGraphRemoteBranchGroup = {
  id: string
  label: string
  url?: string
  children: GitGraphBranchNode[]
}

export type GitGraphBranchTreeData = {
  local: GitGraphBranchNode[]
  remotes: GitGraphRemoteBranchGroup[]
  tags: GitGraphBranchNode[]
}

function insertBranchPath(
  nodes: GitGraphBranchNode[],
  prefix: string,
  segments: string[],
  ref: GitHistoryItemRef
): void {
  const segment = segments[0]
  if (!segment) {
    return
  }
  if (segments.length === 1) {
    if (!nodes.some((node) => node.kind === 'branch' && node.id === ref.id)) {
      nodes.push({ kind: 'branch', id: ref.id, label: segment, ref })
    }
    return
  }
  const folderId = `${prefix}/${segment}`
  let folder = nodes.find(
    (node): node is Extract<GitGraphBranchNode, { kind: 'folder' }> =>
      node.kind === 'folder' && node.id === folderId
  )
  if (!folder) {
    folder = { kind: 'folder', id: folderId, label: segment, children: [] }
    nodes.push(folder)
  }
  insertBranchPath(folder.children, folderId, segments.slice(1), ref)
}

function sortBranchNodes(nodes: GitGraphBranchNode[], currentRefId?: string): void {
  nodes.sort((left, right) => {
    if (left.kind !== right.kind) {
      return left.kind === 'folder' ? -1 : 1
    }
    if (left.kind === 'branch' && right.kind === 'branch') {
      const leftCurrent = left.id === currentRefId ? 0 : 1
      const rightCurrent = right.id === currentRefId ? 0 : 1
      if (leftCurrent !== rightCurrent) {
        return leftCurrent - rightCurrent
      }
    }
    return left.label.localeCompare(right.label)
  })
  for (const node of nodes) {
    if (node.kind === 'folder') {
      sortBranchNodes(node.children, currentRefId)
    }
  }
}

export function buildGitGraphBranchTree(
  refs: readonly GitHistoryItemRef[],
  query: string,
  currentRefId?: string,
  remoteConfigs?: readonly { name: string; url?: string }[]
): GitGraphBranchTreeData {
  const search = query.trim()
  const folded = search ? toComposedSearchQuery(search) : undefined
  const local: GitGraphBranchNode[] = []
  const remoteNodes = new Map<string, GitGraphRemoteBranchGroup>()
  for (const remote of remoteConfigs ?? []) {
    if (
      folded &&
      !includesComposedSearchText(remote.name.toLowerCase(), folded) &&
      !(remote.url && includesComposedSearchText(remote.url.toLowerCase(), folded))
    ) {
      continue
    }
    remoteNodes.set(remote.name, {
      id: `remote:${remote.name}`,
      label: remote.name,
      ...(remote.url ? { url: remote.url } : {}),
      children: []
    })
  }
  const tags: GitGraphBranchNode[] = []
  for (const ref of refs) {
    const id = ref.id
    if (folded && !includesComposedSearchText(ref.name.toLowerCase(), folded)) {
      continue
    }
    if (id.startsWith('refs/heads/')) {
      const name = id.slice('refs/heads/'.length)
      insertBranchPath(local, 'local', name.split('/').filter(Boolean), ref)
    } else if (id.startsWith('refs/remotes/')) {
      const name = id.slice('refs/remotes/'.length)
      const segments = name.split('/').filter(Boolean)
      const remote = segments[0]
      if (!remote) {
        continue
      }
      const rest = segments.length > 1 ? segments.slice(1) : [remote]
      let group = remoteNodes.get(remote)
      if (!group) {
        group = { id: `remote:${remote}`, label: remote, children: [] }
        remoteNodes.set(remote, group)
      }
      insertBranchPath(group.children, `remote:${remote}`, rest, ref)
    } else if (id.startsWith('refs/tags/')) {
      const name = id.slice('refs/tags/'.length)
      insertBranchPath(tags, 'tags', name.split('/').filter(Boolean), ref)
    }
  }
  sortBranchNodes(local, currentRefId)
  sortBranchNodes(tags, currentRefId)
  const remotes = [...remoteNodes.values()].sort((left, right) =>
    left.label.localeCompare(right.label)
  )
  for (const remote of remotes) {
    sortBranchNodes(remote.children, currentRefId)
  }
  return { local, remotes, tags }
}

export function countGitGraphBranchNodes(nodes: readonly GitGraphBranchNode[]): number {
  let count = 0
  for (const node of nodes) {
    count += node.kind === 'branch' ? 1 : countGitGraphBranchNodes(node.children)
  }
  return count
}

export function findGitGraphBranchName(
  refs: readonly GitHistoryItemRef[],
  refId: string
): string | undefined {
  return refs.find((ref) => ref.id === refId)?.name
}

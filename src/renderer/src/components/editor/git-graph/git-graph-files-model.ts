import type { GitBranchChangeEntry } from '../../../../../shared/git/diff/git-diff-compare-types'

export type GitGraphFileTreeNode =
  | { kind: 'file'; id: string; name: string; entry: GitBranchChangeEntry }
  | {
      kind: 'folder'
      id: string
      name: string
      children: GitGraphFileTreeNode[]
      fileCount: number
    }

function sortNodes(nodes: GitGraphFileTreeNode[]): void {
  nodes.sort((left, right) => {
    if (left.kind !== right.kind) {
      return left.kind === 'folder' ? -1 : 1
    }
    return left.name.localeCompare(right.name)
  })
  for (const node of nodes) {
    if (node.kind === 'folder') {
      sortNodes(node.children)
    }
  }
}

function countFiles(nodes: readonly GitGraphFileTreeNode[]): number {
  let count = 0
  for (const node of nodes) {
    count += node.kind === 'file' ? 1 : countFiles(node.children)
  }
  return count
}

function compactFolderChain(
  node: Extract<GitGraphFileTreeNode, { kind: 'folder' }>
): Extract<GitGraphFileTreeNode, { kind: 'folder' }> {
  let name = node.name
  let current = node
  while (current.children.length === 1 && current.children[0]!.kind === 'folder') {
    const child = current.children[0] as Extract<GitGraphFileTreeNode, { kind: 'folder' }>
    name = `${name}/${child.name}`
    current = child
  }
  return {
    ...current,
    id: current.id,
    name,
    children: current.children.map((child) =>
      child.kind === 'folder' ? compactFolderChain(child) : child
    )
  }
}

export function buildGitGraphFileTree(
  entries: readonly GitBranchChangeEntry[]
): GitGraphFileTreeNode[] {
  const roots: GitGraphFileTreeNode[] = []
  const folders = new Map<string, Extract<GitGraphFileTreeNode, { kind: 'folder' }>>()
  for (const entry of entries) {
    const normalized = entry.path.replaceAll('\\', '/')
    const segments = normalized.split('/').filter(Boolean)
    const name = segments.at(-1) ?? normalized
    let children = roots
    let path = ''
    for (const segment of segments.slice(0, -1)) {
      path = path ? `${path}/${segment}` : segment
      let folder = folders.get(path)
      if (!folder) {
        folder = { kind: 'folder', id: path, name: segment, children: [], fileCount: 0 }
        folders.set(path, folder)
        children.push(folder)
      }
      children = folder.children
    }
    children.push({ kind: 'file', id: normalized, name, entry })
  }
  const updateCounts = (nodes: GitGraphFileTreeNode[]): void => {
    for (const node of nodes) {
      if (node.kind === 'folder') {
        updateCounts(node.children)
        node.fileCount = countFiles(node.children)
      }
    }
  }
  sortNodes(roots)
  updateCounts(roots)
  return roots.map((node) => {
    if (node.kind === 'file') {
      return node
    }
    return {
      ...node,
      children: node.children.map((child) =>
        child.kind === 'folder' ? compactFolderChain(child) : child
      )
    }
  })
}

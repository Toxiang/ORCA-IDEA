import { describe, expect, it } from 'vitest'
import type { DirCache, TreeNode } from './file-explorer-types'
import {
  isJavaPackageDirectoryName,
  isJavaSourceRootAncestor,
  isJavaSourceRootPath,
  javaPackageChainLoadTargets,
  javaSourceRootForPath
} from './java-package-projection'
import { createVisibleFileExplorerRowProjection } from './useFileExplorerVisibleRowProjection'

const ROOT = 'C:\\repo'

function dir(relativePath: string, depth: number): TreeNode {
  return {
    name: relativePath.split('/').pop() ?? relativePath,
    path: `${ROOT}\\${relativePath.replaceAll('/', '\\')}`,
    relativePath,
    isDirectory: true,
    depth
  }
}

function file(relativePath: string, depth: number): TreeNode {
  return { ...dir(relativePath, depth), isDirectory: false }
}

function cache(rows: TreeNode[]): Record<string, DirCache> {
  const byParent = new Map<string, TreeNode[]>()
  for (const row of rows) {
    const parent = row.relativePath.split('/').slice(0, -1).join('/')
    byParent.set(parent, [...(byParent.get(parent) ?? []), row])
  }
  const result: Record<string, DirCache> = {}
  for (const row of rows.filter((row) => row.isDirectory)) {
    const children = byParent.get(row.relativePath) ?? []
    result[row.path] = { children }
  }
  result[ROOT] = { children: byParent.get('') ?? [] }
  return result
}

function nodePath(relativePath: string): string {
  return `${ROOT}\\${relativePath.replaceAll('/', '\\')}`
}

function project(
  rows: TreeNode[],
  compactFolders = false,
  expandedRelativePaths?: readonly string[]
) {
  const expanded = expandedRelativePaths
    ? new Set(expandedRelativePaths.map((relativePath) => nodePath(relativePath)))
    : new Set(rows.filter((row) => row.isDirectory).map((row) => row.path))
  return createVisibleFileExplorerRowProjection(
    { dirCache: cache(rows), expanded, worktreePath: ROOT },
    { compactFolders, ignoredSet: new Set(), showDotfiles: true, showGitIgnoredFiles: true }
  )
}

function names(projection: ReturnType<typeof project>): string[] {
  return projection
    .getVisibleSlice(0, projection.getVisibleCount() - 1)
    .map((row) =>
      row.isJavaPackage
        ? row.name
        : (row.segments?.map((segment) => segment.name).join('/') ?? row.name)
    )
}

describe('Java package row projection', () => {
  it('keeps source-root levels and merges a continuous package chain with real paths', () => {
    const rows = [
      dir('src', 0),
      dir('src/main', 1),
      dir('src/main/java', 2),
      dir('src/main/java/com', 3),
      dir('src/main/java/com/ecloud', 4),
      dir('src/main/java/com/ecloud/bms', 5),
      dir('src/main/java/com/ecloud/bms/action', 6),
      dir('src/main/java/com/ecloud/bms/api', 6),
      file('src/main/java/com/ecloud/bms/action/Action.java', 7),
      file('src/main/java/com/ecloud/bms/api/BmsWebShellApi.java', 7)
    ]
    const projection = project(rows)

    expect(names(projection)).toEqual([
      'src',
      'main',
      'java',
      'com.ecloud.bms',
      'action',
      'Action.java',
      'api',
      'BmsWebShellApi.java'
    ])
    expect(projection.getRowAtIndex(2)?.isJavaSourceRoot).toBe(true)
    const packageRow = projection.getRowAtIndex(3)
    expect(packageRow?.isJavaPackage).toBe(true)
    expect(packageRow?.path).toBe(`${ROOT}\\src\\main\\java\\com\\ecloud\\bms`)
    expect(packageRow?.segments?.map((row) => row.path)).toEqual([
      `${ROOT}\\src\\main\\java\\com`,
      `${ROOT}\\src\\main\\java\\com\\ecloud`,
      `${ROOT}\\src\\main\\java\\com\\ecloud\\bms`
    ])
    expect(projection.getIndexByPath(`${ROOT}\\src\\main\\java\\com\\ecloud`)).toBe(3)
  })

  it('stops at first-level branching and keeps both branches under the package row', () => {
    const rows = [
      dir('src', 0),
      dir('src/main', 1),
      dir('src/main/java', 2),
      dir('src/main/java/com', 3),
      dir('src/main/java/com/example', 4),
      dir('src/main/java/com/example/api', 5),
      file('src/main/java/com/example/api/Api.java', 6),
      dir('src/main/java/com/other', 4),
      file('src/main/java/com/other/Other.java', 5)
    ]
    const projection = project(rows)

    expect(names(projection)).toEqual([
      'src',
      'main',
      'java',
      'com',
      'example.api',
      'Api.java',
      'other',
      'Other.java'
    ])
    expect(projection.getRowAtIndex(3)?.isJavaPackage).toBe(true)
    expect(projection.getRowAtIndex(3)?.segments).toBeUndefined()
  })

  it('stops at resources, classes, and branching while retaining their nodes', () => {
    const rows = [
      dir('module-a', 0),
      dir('module-a/src', 1),
      dir('module-a/src/test', 2),
      dir('module-a/src/test/java', 3),
      dir('module-a/src/test/java/com', 4),
      dir('module-a/src/test/java/com/example', 5),
      dir('module-a/src/test/java/com/example/api', 6),
      file('module-a/src/test/java/com/example/settings.json', 6),
      file('module-a/src/test/java/com/example/api/Api.java', 7)
    ]
    const projection = project(rows)

    expect(names(projection)).toEqual([
      'module-a',
      'src',
      'test',
      'java',
      'com.example',
      'api',
      'Api.java',
      'settings.json'
    ])
    expect(projection.getRowAtIndex(4)?.path).toBe(nodePath('module-a/src/test/java/com/example'))
  })

  it('merges the loaded single-child chain from a cold Java source root, with Unicode package names', () => {
    const rows = [
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      dir('orders/src/main/java/com', 4),
      dir('orders/src/main/java/com/示例', 5),
      dir('orders/src/main/java/com/示例/支付', 6),
      file('orders/src/main/java/com/示例/支付/Pay.java', 7)
    ]
    const projection = project(rows, false, [
      'orders',
      'orders/src',
      'orders/src/main',
      'orders/src/main/java'
    ])

    expect(names(projection)).toEqual(['orders', 'src', 'main', 'java', 'com.示例.支付'])
    const packageRow = projection.getRowAtIndex(4)
    expect(packageRow?.isJavaPackage).toBe(true)
    expect(packageRow?.path).toBe(nodePath('orders/src/main/java/com/示例/支付'))
    expect(packageRow?.segments?.map((segment) => segment.name)).toEqual(['com', '示例', '支付'])
    expect(projection.getIndexByPath(nodePath('orders/src/main/java/com/示例'))).toBe(4)
  })

  it('loads the next single-child package listing without treating unknown folders as empty', () => {
    const javaRoot = nodePath('orders/src/main/java')
    const com = dir('orders/src/main/java/com', 4)
    const sample = dir('orders/src/main/java/com/示例', 5)
    const pay = dir('orders/src/main/java/com/示例/支付', 6)
    const rows = [
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      com,
      sample,
      pay,
      file('orders/src/main/java/com/示例/支付/Pay.java', 7)
    ]
    const dirCache = cache(rows)
    const deleteListing = (node: TreeNode) => {
      const copy = { ...dirCache }
      delete copy[node.path]
      return copy
    }
    const expanded = new Set([
      nodePath('orders'),
      nodePath('orders/src'),
      nodePath('orders/src/main'),
      javaRoot
    ])
    const loading = new Set<string>()

    expect(
      javaPackageChainLoadTargets({
        dirCache: deleteListing(sample),
        expanded,
        loadingDirPaths: loading,
        worktreePath: ROOT
      })
    ).toEqual([sample.path])
    expect(
      javaPackageChainLoadTargets({
        dirCache: deleteListing(com),
        expanded,
        loadingDirPaths: new Set([com.path]),
        worktreePath: ROOT
      })
    ).toEqual([])
  })

  it('probes each visible top-level package chain from an expanded source root', () => {
    const com = dir('orders/src/main/java/com', 4)
    const example = dir('orders/src/main/java/com/example', 5)
    const demo = dir('orders/src/main/java/com/example/demo', 6)
    const org = dir('orders/src/main/java/org', 4)
    const acme = dir('orders/src/main/java/org/acme', 5)
    const app = dir('orders/src/main/java/org/acme/app', 6)
    const rows = [
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      com,
      example,
      demo,
      file('orders/src/main/java/com/example/demo/Demo.java', 7),
      org,
      acme,
      app,
      file('orders/src/main/java/org/acme/app/App.java', 7)
    ]
    const fullCache = cache(rows)
    const remove = (nodes: TreeNode[]) => {
      const copy = { ...fullCache }
      for (const node of nodes) {
        delete copy[node.path]
      }
      return copy
    }
    const expanded = new Set([
      nodePath('orders'),
      nodePath('orders/src'),
      nodePath('orders/src/main'),
      nodePath('orders/src/main/java')
    ])

    expect(
      javaPackageChainLoadTargets({
        dirCache: remove([com, org]),
        expanded,
        loadingDirPaths: new Set(),
        worktreePath: ROOT
      }).sort()
    ).toEqual([com.path, org.path].sort())
    expect(
      javaPackageChainLoadTargets({
        dirCache: remove([example, acme]),
        expanded,
        loadingDirPaths: new Set(),
        worktreePath: ROOT
      }).sort()
    ).toEqual([example.path, acme.path].sort())
    expect(
      javaPackageChainLoadTargets({
        dirCache: remove([demo, app]),
        expanded,
        loadingDirPaths: new Set(),
        worktreePath: ROOT
      }).sort()
    ).toEqual([demo.path, app.path].sort())
  })

  it('uses the same visible-child and stop rules as projection for hidden dotfiles and branches', () => {
    const javaRoot = nodePath('orders/src/main/java')
    const com = dir('orders/src/main/java/com', 4)
    const example = dir('orders/src/main/java/com/example', 5)
    const demo = dir('orders/src/main/java/com/example/demo', 6)
    const rows = [
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      com,
      example,
      demo,
      file('orders/src/main/java/com/.DS_Store', 5),
      file('orders/src/main/java/com/example/demo/Demo.java', 7)
    ]
    const expanded = new Set([
      nodePath('orders'),
      nodePath('orders/src'),
      nodePath('orders/src/main'),
      javaRoot
    ])
    const shouldHideRow = (row: TreeNode) => row.name === '.DS_Store'
    const fullCache = cache(rows)
    const withoutDemo = { ...fullCache }
    delete withoutDemo[demo.path]

    expect(
      javaPackageChainLoadTargets({
        dirCache: withoutDemo,
        expanded,
        loadingDirPaths: new Set(),
        worktreePath: ROOT,
        shouldHideRow
      })
    ).toEqual([demo.path])
    const projection = createVisibleFileExplorerRowProjection(
      { dirCache: fullCache, expanded, worktreePath: ROOT },
      {
        compactFolders: false,
        ignoredSet: new Set(),
        showDotfiles: false,
        showGitIgnoredFiles: true
      }
    )
    expect(names(projection)).toEqual(['orders', 'src', 'main', 'java', 'com.example.demo'])

    const branch = dir('orders/src/main/java/com/branch', 5)
    const other = dir('orders/src/main/java/com/other', 5)
    const branchCache = cache([
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      com,
      branch,
      other
    ])
    expect(
      javaPackageChainLoadTargets({
        dirCache: branchCache,
        expanded,
        loadingDirPaths: new Set(),
        worktreePath: ROOT
      })
    ).toEqual([])
  })

  it('keeps multi-module source-root ancestry separate with Compact Folders', () => {
    const rows = [
      dir('orders', 0),
      dir('orders/src', 1),
      dir('orders/src/main', 2),
      dir('orders/src/main/java', 3),
      dir('orders/src/main/java/com', 4),
      dir('orders/src/main/java/com/示例', 5),
      dir('orders/src/main/java/com/示例/支付', 6),
      file('orders/src/main/java/com/示例/支付/Pay.java', 7),
      dir('orders/src/test', 1),
      dir('orders/src/test/java', 2),
      dir('orders/src/test/java/com', 3),
      dir('orders/src/test/java/com/示例', 4),
      file('orders/src/test/java/com/示例/PayTest.java', 5)
    ]
    const projection = project(rows, true)

    expect(names(projection)).toEqual([
      'orders',
      'src',
      'main',
      'java',
      'com.示例.支付',
      'Pay.java',
      'test',
      'java',
      'com.示例',
      'PayTest.java'
    ])
  })

  it('matches Java source roots by full segments and accepts Unicode package names', () => {
    expect(javaSourceRootForPath('orders/src/main/java/com/示例')).toBe('orders/src/main/java')
    expect(javaSourceRootForPath('orders/src/test/java/com/示例')).toBe('orders/src/test/java')
    expect(javaSourceRootForPath('src/main/java-copy/com/示例')).toBeNull()
    expect(javaSourceRootForPath('other/java/com/示例')).toBeNull()
    expect(isJavaSourceRootPath('orders/src/main/java')).toBe(true)
    expect(isJavaSourceRootPath('orders/src/main/java-copy')).toBe(false)
    expect(isJavaSourceRootAncestor('orders/src')).toBe(true)
    expect(isJavaSourceRootAncestor('orders/src/main')).toBe(true)
    expect(isJavaPackageDirectoryName('示例')).toBe(true)
    expect(isJavaPackageDirectoryName('支付')).toBe(true)
    expect(isJavaPackageDirectoryName('java-copy')).toBe(false)
  })

  it('does not merge outside a source root and keeps ordinary Compact Folders behavior', () => {
    const rows = [
      dir('src', 0),
      dir('src/main', 1),
      dir('src/main/java', 2),
      dir('src/main/java/com', 3),
      dir('src/main/java/com/example', 4),
      dir('other', 0),
      dir('other/com', 1),
      dir('other/com/example', 2),
      file('other/com/example/Plain.java', 3)
    ]
    const projection = project(rows, true)

    expect(names(projection)).toEqual([
      'src',
      'main',
      'java',
      'com.example',
      'other/com/example',
      'Plain.java'
    ])
  })
})

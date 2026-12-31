import type { DirEntry } from '../../../../../../shared/file-listing/directory-entry'
import { splitPathSegments } from '../../../../../../shared/file-access/cross-platform-path'

export function shouldIncludeFileExplorerEntry(entry: DirEntry): boolean {
  return entry.name !== '.git' && entry.name !== 'node_modules'
}

function isDotfileSegment(segment: string): boolean {
  return segment.length > 1 && segment !== '..' && segment.startsWith('.')
}

const JAVA_METADATA = new Set([
  '.project',
  '.classpath',
  '.settings',
  '.factorypath',
  '.metadata',
  '.apt_generated',
  '.apt_generated_tests',
  '.jdtls',
  '.jdtls-workspace'
])

export function isExplorerPathHidden(
  relativePath: string,
  rootPath: string | null | undefined,
  showDotfiles: boolean,
  showJavaMetadata?: boolean
): boolean {
  if (
    (showDotfiles && showJavaMetadata !== false) ||
    (!relativePath.startsWith('.') && !relativePath.includes('/.') && !relativePath.includes('\\.'))
  ) {
    return false
  }
  return splitPathSegments(relativePath, rootPath).some((segment) =>
    showJavaMetadata !== undefined && JAVA_METADATA.has(segment)
      ? !showJavaMetadata
      : !showDotfiles && isDotfileSegment(segment)
  )
}

export function isDotfileRelativePath(relativePath: string, rootPath?: string | null): boolean {
  return isExplorerPathHidden(relativePath, rootPath, false)
}

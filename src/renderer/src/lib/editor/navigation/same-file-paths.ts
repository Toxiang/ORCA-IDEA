import { isWindowsAbsolutePathLike } from '../../../../../shared/file-access/cross-platform-path'

/** Compares two file paths across POSIX/Windows slash styles and Windows drive-letter casing. */
export function areSameFilePaths(a: string, b: string, worktreePath?: string): boolean {
  if (a === b) {
    return true
  }
  // Why: on POSIX a backslash is a file-name character; without a root, an absolute POSIX path still proves the style.
  const separatorRoot = worktreePath ?? [a, b].find((path) => path.startsWith('/'))
  const foldBackslashes = !separatorRoot || isWindowsAbsolutePathLike(separatorRoot)
  const normA = foldBackslashes ? a.replace(/\\/g, '/') : a
  const normB = foldBackslashes ? b.replace(/\\/g, '/') : b
  if (normA === normB) {
    return true
  }
  const caseInsensitive =
    /^[a-zA-Z]:/.test(worktreePath ?? '') || /^[a-zA-Z]:/.test(normA) || /^[a-zA-Z]:/.test(normB)
  return caseInsensitive && normA.toLowerCase() === normB.toLowerCase()
}

/** Coarse lookup key using the same separator/case rules as areSameFilePaths; verify collisions with areSameFilePaths. */
export function sameFilePathLookupKey(filePath: string, worktreePath?: string): string {
  const windowsRoot = Boolean(worktreePath && isWindowsAbsolutePathLike(worktreePath))
  const drivePath = /^[a-zA-Z]:/.test(worktreePath ?? '') || /^[a-zA-Z]:/.test(filePath)
  const foldBackslashes = worktreePath ? windowsRoot : !filePath.startsWith('/')
  let key = foldBackslashes ? filePath.replace(/\\/g, '/') : filePath
  if (drivePath) {
    key = key.toLowerCase()
  }
  return key
}

/** Splits a path for display using workspace path flavor; backslash is a name character on POSIX roots. */
export function splitSameFilePathSegments(filePath: string, worktreePath?: string): string[] {
  const separatorRoot = worktreePath ?? (filePath.startsWith('/') ? filePath : undefined)
  const foldBackslashes = !separatorRoot || isWindowsAbsolutePathLike(separatorRoot)
  const normalized = foldBackslashes ? filePath.replace(/\\/g, '/') : filePath
  return normalized.split('/').filter(Boolean)
}

import type {
  JavaFieldWatchMode,
  JavaFieldWatchpoint,
  JavaMethodBreakpoint
} from '../../../../shared/java-navigation/java-run'

const LIMIT = 64

function storageKey(key: string, suffix: string): string {
  return `${key}:${suffix}`
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

export function pinnedFieldKey(ownerType: string, fieldName: string): string {
  return JSON.stringify([ownerType, fieldName])
}

export function objectMarkKey(sessionId: string, objectId: string): string {
  return JSON.stringify([sessionId, objectId])
}

export function loadFieldWatchpoints(key: string): JavaFieldWatchpoint[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(key, 'field-watchpoints')) ?? '[]')
    if (!Array.isArray(raw)) {
      return []
    }
    const seen = new Set<string>()
    const result: JavaFieldWatchpoint[] = []
    for (const item of raw.slice(0, LIMIT)) {
      if (!item || typeof item !== 'object') {
        continue
      }
      const record = item as Record<string, unknown>
      const id = text(record.id, 128)
      const className = text(record.className, 512).trim()
      const fieldName = text(record.fieldName, 512).trim()
      const mode = record.mode
      if (
        !id ||
        seen.has(id) ||
        !className ||
        !fieldName ||
        (mode !== 'write' && mode !== 'read' && mode !== 'readWrite')
      ) {
        continue
      }
      seen.add(id)
      result.push({
        id,
        className,
        fieldName,
        mode: mode as JavaFieldWatchMode,
        enabled: record.enabled !== false
      })
    }
    return result
  } catch {
    return []
  }
}

export function saveFieldWatchpoints(key: string, points: JavaFieldWatchpoint[]): void {
  try {
    localStorage.setItem(
      storageKey(key, 'field-watchpoints'),
      JSON.stringify(points.slice(0, LIMIT))
    )
  } catch {}
}

export function loadMethodBreakpoints(key: string): JavaMethodBreakpoint[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(key, 'method-breakpoints')) ?? '[]')
    if (!Array.isArray(raw)) {
      return []
    }
    const seen = new Set<string>()
    const result: JavaMethodBreakpoint[] = []
    for (const item of raw.slice(0, LIMIT)) {
      if (!item || typeof item !== 'object') {
        continue
      }
      const record = item as Record<string, unknown>
      const id = text(record.id, 128)
      const className = text(record.className, 512).trim()
      const methodName = text(record.methodName, 512).trim()
      const signature = text(record.signature, 1024).trim()
      const entry = record.entry !== false
      const exit = record.exit !== false
      if (!id || seen.has(id) || !className || !methodName || (!entry && !exit)) {
        continue
      }
      seen.add(id)
      result.push({
        id,
        className,
        methodName,
        signature,
        entry,
        exit,
        enabled: record.enabled !== false
      })
    }
    return result
  } catch {
    return []
  }
}

export function saveMethodBreakpoints(key: string, points: JavaMethodBreakpoint[]): void {
  try {
    localStorage.setItem(
      storageKey(key, 'method-breakpoints'),
      JSON.stringify(points.slice(0, LIMIT))
    )
  } catch {}
}

export function loadPinnedFields(key: string): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(key, 'pinned-fields')) ?? '[]')
    return Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === 'string').slice(0, 256)
      : []
  } catch {
    return []
  }
}

export function savePinnedFields(key: string, list: string[]): void {
  try {
    localStorage.setItem(storageKey(key, 'pinned-fields'), JSON.stringify(list.slice(0, 256)))
  } catch {}
}

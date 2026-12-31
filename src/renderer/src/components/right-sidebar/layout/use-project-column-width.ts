import { useSyncExternalStore } from 'react'
import {
  PROJECT_COLUMN_MIN_WIDTH,
  PROJECT_COLUMN_MAX_WIDTH,
  PROJECT_COLUMN_WIDTH
} from './right-sidebar-width'

const STORAGE_KEY = 'orca.explorer.projectColumnWidth'
const listeners = new Set<() => void>()
let preferredWidth: number | undefined
let draftWidth: number | null = null

function readPreferredWidth(): number {
  if (preferredWidth === undefined) {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY))
      preferredWidth =
        saved >= PROJECT_COLUMN_MIN_WIDTH && saved <= PROJECT_COLUMN_MAX_WIDTH
          ? saved
          : PROJECT_COLUMN_WIDTH
    } catch {
      preferredWidth = PROJECT_COLUMN_WIDTH
    }
  }
  return preferredWidth
}

function readLiveWidth(): number {
  return draftWidth ?? readPreferredWidth()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The handle paints its own draft. Only the opposite dock needs to react during dragging.
export function useProjectColumnWidth(live = false): number {
  return useSyncExternalStore(subscribe, live ? readLiveWidth : readPreferredWidth)
}

export function setProjectColumnDraft(width: number | null): void {
  if (draftWidth !== width) {
    draftWidth = width
    listeners.forEach((listener) => listener())
  }
}

export function saveProjectColumnWidth(width: number): void {
  preferredWidth = width
  try {
    localStorage.setItem(STORAGE_KEY, String(width))
  } catch {
    // Keep the preference for this window when storage is unavailable.
  }
  listeners.forEach((listener) => listener())
}

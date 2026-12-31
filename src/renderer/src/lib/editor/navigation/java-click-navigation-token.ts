import type * as Monaco from 'monaco-editor'

export function createCancellationToken(): {
  token: Monaco.CancellationToken
  cancel: () => void
} {
  let cancelled = false
  const listeners = new Set<() => void>()
  const token: Monaco.CancellationToken = {
    get isCancellationRequested() {
      return cancelled
    },
    onCancellationRequested: (listener, thisArgs, disposables) => {
      const invoke = (): void => {
        listener.call(thisArgs, undefined)
      }
      if (cancelled) {
        invoke()
        return { dispose: () => {} }
      }
      listeners.add(invoke)
      const disposable = {
        dispose: () => {
          listeners.delete(invoke)
        }
      }
      disposables?.push(disposable)
      return disposable
    }
  }
  return {
    token,
    cancel: () => {
      if (cancelled) {
        return
      }
      cancelled = true
      const pending = Array.from(listeners)
      listeners.clear()
      for (const listener of pending) {
        listener()
      }
    }
  }
}

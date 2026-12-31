import type React from 'react'

/** Appearance is fixed to the bundled IDEA theme; plugin themes cannot switch it. */
export function PluginThemeUseNow({
  fallback = null
}: {
  pluginKey: string
  fallback?: React.ReactNode
}): React.JSX.Element | null {
  return fallback ? <>{fallback}</> : null
}

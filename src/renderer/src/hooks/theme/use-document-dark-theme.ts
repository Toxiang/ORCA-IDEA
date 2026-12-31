import { usePluginViewCaptureStore } from '@/store/plugins/capture/plugin-view-capture'

/** The built-in IDEA theme is always dark; no appearance setting or OS scheme changes it. */
export function useSettingsDarkTheme(): boolean {
  const captureDark = usePluginViewCaptureStore((s) => s.dark)
  return captureDark ?? true
}

/** The document is always painted in the built-in dark IDEA theme. */
export function useDocumentDarkTheme(): boolean {
  const captureDark = usePluginViewCaptureStore((s) => s.dark)
  return captureDark ?? true
}

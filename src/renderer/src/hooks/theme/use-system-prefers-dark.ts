/** The bundled IDEA theme is always dark and never follows the OS color scheme. */
export function getSystemPrefersDarkSnapshot(): boolean {
  return true
}

export function subscribeToSystemPrefersDarkChange(_onChange: () => void): () => void {
  return () => {}
}

export function useSystemPrefersDark(): boolean {
  return true
}

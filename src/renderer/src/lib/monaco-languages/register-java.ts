import type * as Monaco from 'monaco-editor'

export function registerJavaLanguage(monaco: Pick<typeof Monaco, 'languages'>): void {
  monaco.languages.registerTokensProviderFactory('java', {
    create: async () => {
      try {
        const { createPierreTokensProvider, defaultPierreScopeMapper } =
          await import('./pierre-token-provider')
        const map = defaultPierreScopeMapper('java')
        return await createPierreTokensProvider('java', (name) => {
          if (name === 'function' || name.startsWith('function.')) {
            return 'function.java'
          }
          if (name === 'property') {
            return 'variable.other.property.java'
          }
          return map(name)
        })
      } catch {
        const { language } = await import('monaco-editor/esm/vs/basic-languages/java/java.js')
        return language
      }
    }
  })
}

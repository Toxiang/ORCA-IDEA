import type { Plugin } from 'vite'
import actions from '../../src/shared/theme/idea-actions.json'
import { actionPaths } from '../../src/renderer/src/assets/idea-actions/paths.ts'

const moduleId = '\0orca:idea-actions'

// Keep named imports tree-shakeable, including compatibility aliases such as Loader2.
export function ideaActionIcons(): Plugin {
  return {
    name: 'orca-idea-actions',
    enforce: 'pre',
    resolveId(id, importer) {
      if (
        id === 'lucide-react' &&
        importer &&
        importer !== moduleId &&
        !importer.includes('/node_modules/')
      ) {
        return moduleId
      }
      return null
    },
    load(id) {
      if (id !== moduleId) {
        return null
      }
      // Only expose mapped artwork so new action imports cannot silently use the old glyphs.
      const lines = ["import {createLucideIcon} from 'lucide-react'", 'export {createLucideIcon}']
      for (const [name, entry] of Object.entries(actions)) {
        if (typeof entry === 'string') {
          lines.push(`export {${entry} as ${name}}`)
          continue
        }
        const nodes = actionPaths(entry)
        lines.push(
          `export const ${name} = /* @__PURE__ */ createLucideIcon(${JSON.stringify(entry.icon)},${JSON.stringify(nodes)})`
        )
      }
      return lines.join('\n')
    }
  }
}

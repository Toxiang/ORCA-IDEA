import { readFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const mobileDir = fileURLToPath(new URL('../../../../mobile/', import.meta.url))
// Reuse this shim in component render checks so icon builds match the page.
export const lucideBarrelPlugin = {
  name: 'orca-lucide-barrel-provider',
  setup(build) {
    build.onResolve({ filter: /^\.\.\/createLucideIcon\.mjs$/ }, (args) =>
      /lucide-react-native[\\/]dist[\\/]esm[\\/]icons[\\/]/.test(args.importer)
        ? { path: join(mobileDir, 'src', 'theme', 'idea-action-icon.js') }
        : undefined
    )
    build.onResolve({ filter: /^orca:lucide-native-factory$/ }, () => ({
      path: realpathSync(
        join(
          mobileDir,
          'node_modules',
          'lucide-react-native',
          'dist',
          'esm',
          'createLucideIcon.mjs'
        )
      )
    }))
    build.onLoad({ filter: /lucide-react-native[\\/].*[\\/]context\.mjs$/ }, async (args) => ({
      contents: `${await readFile(args.path, 'utf8')}\nexport const LucideProvider = ({ children }) => children;\n`,
      loader: 'js'
    }))
  }
}

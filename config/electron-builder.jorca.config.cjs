const { join, resolve } = require('node:path')
const { copyFileSync } = require('node:fs')
const base = require('./electron-builder.config.cjs')
const {
  defaultRuntimePaths,
  verifyPackagedJavaNavigationResources
} = require('./scripts/desktop-distribution/windows/java-navigation-runtime.cjs')

const root = resolve(__dirname, '..')
const productName = 'JOrca'
const javaRuntime = process.env.ORCA_JAVA_PORTABLE_STAGE ?? defaultRuntimePaths(root).stageRoot

module.exports = {
  ...base,
  appId: 'com.toxiang.jorca',
  productName,
  protocols: [],
  publish: [],
  directories: { ...base.directories, output: 'dist/jorca' },
  extraMetadata: {
    ...base.extraMetadata,
    name: 'jorca',
    productName,
    homepage: 'https://github.com/Toxiang/ORCA-IDEA',
    main: './jorca.cjs'
  },
  files: [
    ...base.files,
    '!dist{,/**/*}',
    '!.idea{,/**/*}',
    '!*.iml',
    '!out/dev-instance.json',
    { from: 'config/scripts/desktop-distribution/windows/jorca', to: '.', filter: ['jorca.cjs'] }
  ],
  win: {
    ...base.win,
    executableName: productName,
    signtoolOptions: {},
    extraResources: [...base.win.extraResources, { from: javaRuntime, to: 'java-navigation' }]
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    runAfterFinish: false,
    deleteAppDataOnUninstall: false,
    shortcutName: productName,
    uninstallDisplayName: productName,
    createDesktopShortcut: 'always',
    artifactName: 'JOrca-${version}-${arch}-Setup.exe',
    include: join(__dirname, 'nsis', 'jorca.nsh')
  },
  afterPack: async (context) => {
    await base.afterPack(context)
    const resources = join(context.appOutDir, 'resources')
    verifyPackagedJavaNavigationResources(resources)
    copyFileSync(
      join(root, 'LICENSE'),
      join(resources, 'java-navigation', 'licenses', 'Orca-LICENSE.txt')
    )
  }
}

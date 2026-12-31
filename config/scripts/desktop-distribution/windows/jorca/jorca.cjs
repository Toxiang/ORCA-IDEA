const { app } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const base = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'JOrca')
const userData = path.join(base, 'UserData')
process.env.ORCA_CUSTOM_PORTABLE = '1'
process.env.ORCA_JORCA = '1'
if (process.env.ORCA_GENERATE_COMPILE_CACHE !== '1') {
  fs.mkdirSync(userData, { recursive: true })
  app.commandLine.removeSwitch('user-data-dir')
  app.commandLine.appendSwitch('user-data-dir', userData)
  app.setPath('userData', userData)
  app.setPath('sessionData', userData)
  process.env.ORCA_CUSTOM_DAEMON_ROOT = path.join(base, 'DaemonHost')
  process.env.ORCA_USER_DATA_PATH = userData
  process.env.PATH = path.join(process.resourcesPath, 'bin') + path.delimiter + process.env.PATH
}
require(path.join(app.getAppPath(), 'out/main/index.js'))

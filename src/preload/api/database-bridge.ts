import { ipcRenderer } from 'electron'
import { DATABASE_CHANNEL, DATABASE_PICK, type DatabaseApi } from '../../shared/database'

export const databaseApi: DatabaseApi = {
  request: (scope, request) => ipcRenderer.invoke(DATABASE_CHANNEL, scope, request),
  chooseFile: () => ipcRenderer.invoke(DATABASE_PICK)
}

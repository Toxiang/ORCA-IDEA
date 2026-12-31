import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

type GitIdeApi = Pick<
  PreloadApi['git'],
  | 'ideContext'
  | 'idePullPreview'
  | 'idePull'
  | 'idePushPreview'
  | 'idePush'
  | 'ideCommitPreview'
  | 'ideRemoteMutation'
  | 'ideCompareRef'
  | 'ideBranchOp'
>

export const gitIdeApi = {
  ideContext: (args) => ipcRenderer.invoke('git:ideContext', args),
  idePullPreview: (args) => ipcRenderer.invoke('git:idePullPreview', args),
  idePull: (args) => ipcRenderer.invoke('git:idePull', args),
  idePushPreview: (args) => ipcRenderer.invoke('git:idePushPreview', args),
  idePush: (args) => ipcRenderer.invoke('git:idePush', args),
  ideCommitPreview: (args) => ipcRenderer.invoke('git:ideCommitPreview', args),
  ideRemoteMutation: (args) => ipcRenderer.invoke('git:ideRemoteMutation', args),
  ideCompareRef: (args) => ipcRenderer.invoke('git:ideCompareRef', args),
  ideBranchOp: (args) => ipcRenderer.invoke('git:ideBranchOp', args)
} satisfies GitIdeApi

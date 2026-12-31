import type {
  JavaDebugModifyRequest,
  JavaDebugModifyResult,
  JavaLaunch,
  JavaRunSession
} from '../../shared/java-navigation/java-run'

export function assertJavaModifyAllowed(
  kind: string | undefined,
  executionHostId: string | null | undefined
): void {
  if (kind === 'attach') {
    throw new Error('连接模式不支持修改变量')
  }
  if (executionHostId && executionHostId !== 'local') {
    throw new Error('仅本地启动的 JVM 支持修改变量')
  }
}

export async function modifyJavaDebugSession(
  session: {
    req: JavaLaunch
    isDone: () => boolean
    getState: () => JavaRunSession
    rpc: { modify: (req: JavaDebugModifyRequest) => Promise<JavaDebugModifyResult> }
    write: (line: string) => void
  },
  req: JavaDebugModifyRequest
): Promise<JavaDebugModifyResult> {
  assertJavaModifyAllowed(session.req.launch.kind, session.req.executionHostId)
  const initial = session.getState()
  if (
    session.isDone() ||
    initial.status !== 'paused' ||
    !initial.pauseId ||
    req.pauseId !== initial.pauseId
  ) {
    throw new Error('栈帧已失效')
  }
  const result = await session.rpc.modify(req)
  const latest = session.getState()
  if (!session.isDone() && latest.status === 'paused') {
    session.write(`frame ${latest.frame}`)
  }
  return result
}

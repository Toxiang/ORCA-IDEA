import { describe, expect, it } from 'vitest'
import { assertJavaModifyAllowed, modifyJavaDebugSession } from './java-debug-modify-policy'
import type { JavaLaunch, JavaRunSession } from '../../shared/java-navigation/java-run'

describe('Java debug variable modification policy', () => {
  it('rejects attach and non-local execution hosts', () => {
    expect(() => assertJavaModifyAllowed('attach', 'local')).toThrow('连接模式')
    expect(() => assertJavaModifyAllowed('main', 'remote-host')).toThrow('本地')
    expect(() => assertJavaModifyAllowed('main', null)).not.toThrow()
    expect(() => assertJavaModifyAllowed('junit', 'local')).not.toThrow()
    expect(() => assertJavaModifyAllowed(undefined, undefined)).not.toThrow()
  })

  it('rejects stale and attach writes before reaching the debugger rpc', async () => {
    let called = false
    const state = {
      id: 'session',
      status: 'paused',
      pauseId: 7,
      frame: 0,
      frames: [],
      variables: []
    } as unknown as JavaRunSession
    const session = (kind: JavaLaunch['launch']['kind']) => ({
      req: { launch: { kind }, executionHostId: 'local' } as unknown as JavaLaunch,
      isDone: () => false,
      getState: () => state,
      rpc: {
        modify: async () => {
          called = true
          return { oldValue: '', newValue: '' }
        }
      },
      write: () => {}
    })
    const request = {
      worktreeId: 'worktree',
      projectRoot: '/repo',
      id: 'session',
      pauseId: 6,
      target: 'local:count',
      value: '3'
    }
    await expect(modifyJavaDebugSession(session('junit'), request)).rejects.toThrow('栈帧已失效')
    await expect(
      modifyJavaDebugSession(session('attach'), { ...request, pauseId: 7 })
    ).rejects.toThrow('连接模式')
    expect(called).toBe(false)
  })
})

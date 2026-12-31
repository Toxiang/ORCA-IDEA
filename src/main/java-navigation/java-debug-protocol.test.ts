import { describe, expect, it } from 'vitest'
import {
  fieldWatchpointCommand,
  methodBreakpointCommand,
  DebugRequests
} from './java-debug-protocol'
import { DebugSources } from './java-debug-sources'
import type { JavaDebugModifyRequest } from '../../shared/java-navigation/java-run'

const enc = (value: string): string => Buffer.from(value).toString('base64')

describe('Java debug special watch commands', () => {
  it('encodes field watchpoints and skips invalid entries', () => {
    const command = fieldWatchpointCommand([
      { id: 'a', className: ' example.Order ', fieldName: ' status ', mode: 'readWrite' },
      { id: 'b', className: 'example.Order', fieldName: 'total', mode: 'write', enabled: false },
      { id: 'c', className: '', fieldName: 'x', mode: 'write' },
      { id: 'd', className: 'example.Order', fieldName: 'x', mode: 'invalid' as 'write' }
    ])
    expect(command).toBe(
      ['watchpoints', [enc('a'), enc('example.Order'), enc('status'), 'readWrite'].join(':')].join(
        ' '
      )
    )
  })

  it('encodes method breakpoints with signatures and entry/exit flags', () => {
    const command = methodBreakpointCommand([
      {
        id: 'm1',
        className: 'example.Order',
        methodName: 'setStatus',
        signature: ' (String, int) ',
        entry: true,
        exit: false
      },
      {
        id: 'm2',
        className: 'example.Order',
        methodName: 'setStatus',
        signature: '',
        entry: false,
        exit: true
      },
      {
        id: 'm3',
        className: 'example.Order',
        methodName: 'never',
        signature: '',
        entry: false,
        exit: false
      }
    ])
    expect(command).toBe(
      [
        'methods',
        [enc('m1'), enc('example.Order'), enc('setStatus'), enc('(String, int)'), '1', '0'].join(
          ':'
        ),
        [enc('m2'), enc('example.Order'), enc('setStatus'), enc(''), '0', '1'].join(':')
      ].join(' ')
    )
  })

  it('sends the captured pause id and accepts only matching ok results', async () => {
    const lines: string[] = []
    const requests = new DebugRequests((line) => lines.push(line))
    const request: JavaDebugModifyRequest = {
      worktreeId: 'worktree',
      projectRoot: '/repo',
      id: 'session',
      pauseId: 42,
      target: 'local:count',
      value: '3'
    }
    const pending = requests.modify(request)
    expect(lines[0]).toBe(`ask 1 42 modify ${enc('local:count')} ${enc('3')}`)
    requests.receive([
      'result',
      '1',
      'ok',
      `${enc('"2"')}:${enc('"3"')}:${enc('java.lang.String')}`
    ])
    await expect(pending).resolves.toEqual({
      oldValue: '"2"',
      newValue: '"3"',
      typeName: 'java.lang.String'
    })
  })
})

describe('DebugSources snapshot metadata', () => {
  it('decodes special hits and editable object identity metadata', async () => {
    const sources = new DebugSources('C:/repo', [])
    const snapshot = await sources.snapshot([
      'paused',
      enc('main'),
      '0',
      '7',
      `t:${enc('main')}`,
      `r:${enc('')}:0`,
      `f:${enc('example.Order')}:${enc('finish')}:12`,
      `v:${enc('order')}:${enc('example.Order@88')}:1:88:${enc('')}:${enc('')}:${enc('example.Order')}:${enc('')}`,
      `v:${enc('status')}:${enc('"READY"')}:0::${enc('example.Order')}:${enc('status')}:${enc('java.lang.String')}:${enc('field:1:status')}`,
      `h:field-write:${enc('example.Order')}:${enc('status')}:${enc('java.lang.String')}:${enc('null')}:${enc('"READY"')}`
    ])
    expect(snapshot.variables?.[0]).toMatchObject({
      name: 'order',
      objectId: '88',
      declaredType: 'example.Order'
    })
    expect(snapshot.variables?.[1]).toMatchObject({
      name: 'status',
      ownerType: 'example.Order',
      fieldName: 'status',
      declaredType: 'java.lang.String',
      target: 'field:1:status'
    })
    expect(snapshot.hit).toEqual({
      kind: 'field-write',
      className: 'example.Order',
      memberName: 'status',
      signature: 'java.lang.String',
      oldValue: 'null',
      newValue: '"READY"'
    })
  })
})

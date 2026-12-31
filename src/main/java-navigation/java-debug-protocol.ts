import type {
  JavaBreakpoint,
  JavaControl,
  JavaExceptionRule,
  JavaLaunch,
  JavaDebugQuery,
  JavaDebugModifyRequest,
  JavaDebugModifyResult,
  JavaFieldWatchpoint,
  JavaMethodBreakpoint,
  JavaVariablePage,
  JavaVariable
} from '../../shared/java-navigation/java-run'

export function splitJavaArgs(raw: string): string[] {
  if (typeof raw !== 'string' || raw.length > 8192 || raw.includes(String.fromCharCode(0))) {
    throw new Error('无效的启动参数')
  }
  const args: string[] = []
  let word: string | undefined
  let quote = ''
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (!quote && /\s/.test(c)) {
      if (word !== undefined) {
        args.push(word)
      }
      word = undefined
      continue
    }
    word ??= ''
    if (c === '\\' && (raw[i + 1] === '"' || raw[i + 1] === "'")) {
      word += raw[++i]
    } else if (!quote && (c === '"' || c === "'")) {
      quote = c
    } else if (quote && c === quote) {
      quote = ''
    } else {
      word += c
    }
  }
  if (quote) {
    throw new Error('启动参数的引号未闭合')
  }
  if (word !== undefined) {
    args.push(word)
  }
  return args
}

function decode(s: string): string {
  return Buffer.from(s, 'base64').toString('utf8')
}

function optionalDecode(s: string | undefined): string | undefined {
  return s ? decode(s) || undefined : undefined
}

function debuggerError(token: string): string {
  const message = decode(token).replace(/^java\.lang\.\w+: /, '')
  if (message.startsWith('Restart required for structural changes')) {
    return '类结构已改变，当前 JVM 无法热替换。请停止并重新启动调试'
  }
  if (message.startsWith('Class not loaded or ambiguous: ')) {
    return `类尚未加载或存在多个版本，请重启调试 · ${message.split(': ')[1].split('. Retry')[0]}`
  }
  if (message.startsWith('Read-only evaluation')) {
    return '只读求值支持字段、下标和运算，不支持赋值或调用业务方法'
  }
  if (message.startsWith('Unsupported value type')) {
    return `仅支持基本类型和字符串修改 · ${message.split(': ').slice(1).join(': ')}`
  }
  if (message.startsWith('Invalid value for ')) {
    return `输入值格式无效 · ${message.split(': ').slice(1).join(': ')}`
  }
  if (message.startsWith('Stack frame changed')) {
    return '栈帧已切换或已继续执行，请重新暂停后操作'
  }
  if (message.startsWith('Static fields are read-only')) {
    return '静态字段只读，不支持修改'
  }
  return message
    .replace(/^Unknown (field|variable): /, '找不到字段或变量 · ')
    .replace(/^Null reference: /, '空对象无法访问字段 · ')
}

function variable(item: string): JavaVariable {
  const [, name, value, ref, objectId, ownerType, fieldName, declaredType, target] = item.split(':')
  const owner = optionalDecode(ownerType)
  const field = optionalDecode(fieldName)
  const declared = optionalDecode(declaredType)
  const editTarget = optionalDecode(target)
  return {
    name: decode(name),
    value: decode(value),
    ref: Number(ref) || undefined,
    ...(objectId ? { objectId } : {}),
    ...(owner ? { ownerType: owner } : {}),
    ...(field ? { fieldName: field } : {}),
    ...(declared ? { declaredType: declared } : {}),
    ...(editTarget ? { target: editTarget } : {})
  }
}

export class DebugRequests {
  private ended = false
  private nextId = 0
  private pending = new Map<number, (parts: string[]) => void>()
  constructor(private write: (line: string) => void) {}
  close(): void {
    this.ended = true
    for (const respond of this.pending.values()) {
      respond([])
    }
  }
  receive(parts: string[]): void {
    this.pending.get(Number(parts[1]))?.(parts)
  }
  async send(command: string): Promise<string[]> {
    if (this.ended) {
      throw new Error('调试会话已结束')
    }
    if (this.pending.size >= 32) {
      throw new Error('调试请求过多，请稍后再试')
    }
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('调试器响应超时，请检查运行状态'))
      }, 30000)
      this.pending.set(id, (parts) => {
        clearTimeout(timer)
        this.pending.delete(id)
        if (parts[2] === 'ok') {
          resolve(parts.slice(3))
        } else {
          reject(new Error(parts[3] ? debuggerError(parts[3]) : '调试会话已结束'))
        }
      })
      this.write(`ask ${id} ${command}`)
    })
  }
  async query(req: JavaDebugQuery): Promise<JavaVariablePage> {
    let command: string
    if (
      req.action === 'evaluate' &&
      typeof req.expression === 'string' &&
      req.expression.trim() &&
      req.expression.length <= 1024
    ) {
      command = `evaluate ${Buffer.from(req.expression.trim()).toString('base64')}`
    } else if (
      req.action === 'expand' &&
      Number.isSafeInteger(req.ref) &&
      req.ref > 0 &&
      Number.isSafeInteger(req.offset) &&
      req.offset >= 0
    ) {
      command = `expand ${req.ref} ${req.offset}`
    } else {
      throw new Error('请检查表达式或变量，表达式最多 1024 个字符')
    }
    const [more, ...items] = await this.send(`${req.pauseId} ${command}`)
    return { more: more === '1', variables: items.map(variable) }
  }
  async modify(req: JavaDebugModifyRequest): Promise<JavaDebugModifyResult> {
    if (
      typeof req.target !== 'string' ||
      !req.target ||
      req.target.length > 4096 ||
      typeof req.value !== 'string' ||
      req.value.length > 8192
    ) {
      throw new Error('请检查要修改的值')
    }
    const [payload = ''] = await this.send(
      `${req.pauseId} modify ${Buffer.from(req.target).toString('base64')} ${Buffer.from(req.value).toString('base64')}`
    )
    const [oldValue = '', newValue = '', typeName = ''] = payload.split(':')
    return {
      oldValue: decode(oldValue),
      newValue: decode(newValue),
      ...(typeName ? { typeName: decode(typeName) } : {})
    }
  }
}

export function breakpointCommand(points: JavaBreakpoint[], rule?: JavaExceptionRule): string {
  const encode = (text = '') => Buffer.from(text.slice(0, 1024)).toString('base64')
  const mode = rule && ['caught', 'uncaught', 'all'].includes(rule.mode) ? rule.mode : 'off'
  const parts = ['breakpoints', mode, `x${encode(rule?.name?.trim())}`]
  for (const point of points.slice(0, 512)) {
    const { relativePath, line, hit, condition, log, disabled } = point
    const match = /(?:^|\/)src\/(?:main|test)\/java\/(.+)\.java$/.exec(
      relativePath.replaceAll('\\', '/')
    )
    if (!disabled && match && Number.isSafeInteger(line) && line > 0 && line < 2147483647) {
      const name = match[1].replaceAll('/', '.')
      const count = hit && Number.isInteger(hit) && hit > 0 && hit <= 2147483647 ? hit : 0
      parts.push([encode(name), line, count, encode(condition), encode(log)].join(':'))
    }
  }
  return parts.join(' ')
}

export function fieldWatchpointCommand(points: JavaFieldWatchpoint[] = []): string {
  const encode = (text = '') => Buffer.from(text.slice(0, 1024)).toString('base64')
  const specs = points
    .filter(
      (point) =>
        point &&
        point.enabled !== false &&
        point.id &&
        point.className?.trim() &&
        point.fieldName?.trim() &&
        ['write', 'read', 'readWrite'].includes(point.mode)
    )
    .slice(0, 128)
  return [
    'watchpoints',
    ...specs.map((point) =>
      [
        encode(point.id),
        encode(point.className.trim()),
        encode(point.fieldName.trim()),
        point.mode
      ].join(':')
    )
  ].join(' ')
}

export function methodBreakpointCommand(points: JavaMethodBreakpoint[] = []): string {
  const encode = (text = '') => Buffer.from(text.slice(0, 1024)).toString('base64')
  const specs = points
    .filter(
      (point) =>
        point &&
        point.enabled !== false &&
        point.id &&
        point.className?.trim() &&
        point.methodName?.trim() &&
        (point.entry || point.exit)
    )
    .slice(0, 128)
  return [
    'methods',
    ...specs.map((point) =>
      [
        encode(point.id),
        encode(point.className.trim()),
        encode(point.methodName.trim()),
        encode((point.signature ?? '').trim()),
        point.entry ? '1' : '0',
        point.exit ? '1' : '0'
      ].join(':')
    )
  ].join(' ')
}

export class DebugCommandSet {
  private points: string
  private watchpoints: string
  private methods: string

  constructor(req: JavaLaunch) {
    this.points = breakpointCommand(req.breakpoints, req.rule)
    this.watchpoints = fieldWatchpointCommand(req.fieldWatchpoints)
    this.methods = methodBreakpointCommand(req.methodBreakpoints)
  }

  update(
    breakpoints: JavaControl['breakpoints'] = [],
    rule?: JavaExceptionRule,
    fieldWatchpoints?: JavaControl['fieldWatchpoints'],
    methodBreakpoints?: JavaControl['methodBreakpoints']
  ): string[] {
    this.points = breakpointCommand(breakpoints ?? [], rule)
    this.watchpoints = fieldWatchpointCommand(fieldWatchpoints)
    this.methods = methodBreakpointCommand(methodBreakpoints)
    return this.lines()
  }

  lines(): string[] {
    return [this.points, this.watchpoints, this.methods]
  }
}

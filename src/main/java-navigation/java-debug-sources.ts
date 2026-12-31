import path from 'node:path'
import { readFile, realpath, stat } from 'node:fs/promises'
import type { JavaDebugHit, JavaRunSession } from '../../shared/java-navigation/java-run'
import { isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'

function decode(s: string): string {
  return Buffer.from(s, 'base64').toString('utf8')
}

export class DebugSources {
  private paths = new Map<string, string | undefined>()
  private roots: string[]
  constructor(
    private root: string,
    poms: string[]
  ) {
    this.roots = [
      ...new Set(
        poms
          .slice(0, 256)
          .flatMap((pom) =>
            ['src/main/java', 'src/test/java'].map((src) =>
              path.resolve(root, path.dirname(pom), src)
            )
          )
      )
    ].filter((dir) => isStrictlyInsideCanonicalRoot(root, dir))
  }

  private async source(name: string): Promise<string | undefined> {
    const top = name.split('$')[0]
    if (this.paths.has(top)) {
      return this.paths.get(top)
    }
    if (
      !/^[\p{L}\p{N}_.]+$/u.test(top) ||
      /^(java|jdk|javax|sun|org\.springframework|org\.apache\.catalina)\./.test(top)
    ) {
      return undefined
    }
    for (const dir of this.roots) {
      const file = path.join(dir, `${top.replaceAll('.', path.sep)}.java`)
      const actual = await realpath(file).catch(() => null)
      if (
        actual &&
        isStrictlyInsideCanonicalRoot(this.root, actual) &&
        (await stat(actual).catch(() => null))?.isFile()
      ) {
        const relative = path.relative(this.root, actual).split(path.sep).join('/')
        this.paths.set(top, relative)
        return relative
      }
    }
    this.paths.set(top, undefined)
    return undefined
  }

  async snapshot(parts: string[]): Promise<Partial<JavaRunSession>> {
    const [, thread, index, pauseId, ...items] = parts
    const frames: JavaRunSession['frames'] = []
    const variables: JavaRunSession['variables'] = []
    const threads: string[] = []
    let reason = '',
      threadIndex = 0
    let hit: JavaDebugHit | undefined
    for (const item of items) {
      const [kind, a, b, n] = item.split(':')
      if (kind === 't') {
        threads.push(decode(a))
      } else if (kind === 'r') {
        reason = decode(a)
        threadIndex = Number(b)
      } else if (kind === 'v') {
        variables.push(variable(item))
      } else if (kind === 'f') {
        const name = decode(a)
        const line = Number(n)
        frames.push({
          name: `${name}.${decode(b)}`,
          line,
          relativePath: line > 0 ? await this.source(name) : undefined
        })
      } else if (kind === 'h') {
        const pieces = item.split(':')
        const hitKind = pieces[1]
        if (
          ['field-write', 'field-read', 'method-entry', 'method-exit'].includes(hitKind) &&
          pieces[2] &&
          pieces[3]
        ) {
          const signature = optionalDecode(pieces[4])
          const oldValue = optionalDecode(pieces[5])
          const newValue = optionalDecode(pieces[6])
          hit = {
            kind: hitKind as JavaDebugHit['kind'],
            className: decode(pieces[2]),
            memberName: decode(pieces[3]),
            ...(signature ? { signature } : {}),
            ...(oldValue !== undefined ? { oldValue } : {}),
            ...(newValue !== undefined ? { newValue } : {})
          }
        }
      }
    }
    const targets = new Set<string>()
    if (frames[0]?.relativePath) {
      const file = await realpath(path.join(this.root, frames[0].relativePath)).catch(() => null)
      if (
        file &&
        isStrictlyInsideCanonicalRoot(this.root, file) &&
        ((await stat(file).catch(() => null))?.size ?? Infinity) <= 2 * 1024 * 1024
      ) {
        const line =
          (await readFile(file, 'utf8').catch(() => '')).split('\n')[frames[0].line - 1] ?? ''
        for (const call of line.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)\s*\(/gu)) {
          if (
            !['if', 'for', 'while', 'switch', 'catch', 'synchronized', 'return', 'throw'].includes(
              call[1]
            )
          ) {
            targets.add(call[1])
          }
        }
      }
    }
    return {
      status: 'paused',
      threads,
      threadIndex,
      reason,
      targets: [...targets],
      thread: decode(thread),
      frames,
      frame: Number(index),
      pauseId: Number(pauseId),
      variables,
      hit
    }
  }
}

function optionalDecode(s: string | undefined): string | undefined {
  return s ? decode(s) || undefined : undefined
}

function variable(item: string): JavaRunSession['variables'][number] {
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

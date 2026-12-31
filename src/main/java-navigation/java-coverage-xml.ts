import type { JavaCoverageLine } from '../../shared/java-navigation/java-run'

const MAX_LINES_PER_FILE = 20_000
const MAX_TOTAL_LINES = 200_000

export type RawJacocoSource = {
  packageName: string
  name: string
  lines: JavaCoverageLine[]
}

function xmlDecode(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

function xmlAttr(tag: string, name: string): string | undefined {
  return new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1]
}

function xmlNumber(tag: string, name: string): number {
  const raw = xmlAttr(tag, name)
  if (raw === undefined) {
    return 0
  }
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : 0
}

export function parseJacocoXml(xml: string): RawJacocoSource[] {
  const sources: RawJacocoSource[] = []
  let packageName = ''
  let current: RawJacocoSource | null = null
  let totalLines = 0
  const tokens = /<(\/?)([A-Za-z_][\w:.-]*)\b([^>]*)>/g
  for (const match of xml.matchAll(tokens)) {
    const closing = match[1] === '/'
    const name = match[2]
    const attrs = match[3].replace(/\/\s*$/, '')
    if (name === 'package') {
      packageName = closing ? '' : xmlDecode(xmlAttr(attrs, 'name') ?? '')
      continue
    }
    if (name === 'sourcefile') {
      if (closing) {
        if (current) {
          sources.push(current)
          current = null
        }
      } else {
        current = {
          packageName,
          name: xmlDecode(xmlAttr(attrs, 'name') ?? ''),
          lines: []
        }
      }
      continue
    }
    if (closing || name !== 'line' || !current) {
      continue
    }
    const nr = xmlNumber(attrs, 'nr')
    if (nr < 1) {
      continue
    }
    const mi = xmlNumber(attrs, 'mi')
    const ci = xmlNumber(attrs, 'ci')
    const mb = xmlNumber(attrs, 'mb')
    const cb = xmlNumber(attrs, 'cb')
    if (mi === 0 && ci === 0 && mb === 0 && cb === 0) {
      continue
    }
    if (current.lines.length >= MAX_LINES_PER_FILE || totalLines >= MAX_TOTAL_LINES) {
      throw new Error('JaCoCo coverage report exceeds the line budget')
    }
    totalLines += 1
    current.lines.push({
      line: nr,
      coveredInstructions: ci,
      branchesTotal: mb + cb,
      branchesCovered: cb
    })
  }
  if (current) {
    sources.push(current)
  }
  return sources
}

import type { QueryResult } from '../../../../shared/database'

function field(value: string | null): string {
  if (value === null) {
    return ''
  }
  // Keep spreadsheet imports from treating untrusted cells as formulas.
  const protect = /^\s*[=+\-@]/.test(value) && !/^[+-]?\d+(?:\.\d+)?$/.test(value)
  return `"${protect ? "'" : ''}${value.replaceAll('"', '""')}"`
}

export function* resultCsv(result: QueryResult): Generator<Uint8Array> {
  const encoder = new TextEncoder()
  yield encoder.encode(`\uFEFF${result.columns.map(field).join(',')}\r\n`)
  let buffer = ''
  for (const row of result.rows) {
    buffer += `${row.map(field).join(',')}\r\n`
    if (buffer.length > 32000) {
      const bytes = encoder.encode(buffer)
      for (let start = 0; start < bytes.length; start += 128 * 1024) {
        yield bytes.subarray(start, start + 128 * 1024)
      }
      buffer = ''
    }
  }
  if (buffer) {
    yield encoder.encode(buffer)
  }
}

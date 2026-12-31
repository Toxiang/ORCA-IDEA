export function dependencyPaths(output: string) {
  const parents: string[] = []
  const paths: { chain: string[]; conflict?: string }[] = []
  for (const line of output.split('\n')) {
    const m = /(?:^|\[INFO\] | - )((?:\|  |   )*)(?:\+- |\\- )\(?([\w.-]+:[\w.-]+):([^\s)]+)/.exec(
      line
    )
    if (!m) {
      continue
    }
    const depth = m[1].length / 3
    const version = m[3].split(':').at(-2)
    if (depth > parents.length) {
      continue
    }
    parents.length = depth
    parents.push(`${m[2]}:${version}`)
    paths.push({
      chain: [...parents],
      conflict: /omitted for conflict with ([^\s)]+)/.exec(line)?.[1]
    })
  }
  return paths
}
export function exclusionXml(coordinate: string) {
  const [group, artifact] = coordinate.split(':')
  return `<exclusions>\n  <exclusion>\n    <groupId>${group}</groupId>\n    <artifactId>${artifact}</artifactId>\n  </exclusion>\n</exclusions>`
}

import type { IconNode } from 'lucide-react'

export function actionPaths(entry: {
  box?: string
  paths: { d: string; fill?: string }[]
}): IconNode {
  const [x, y, w, h] = (entry.box ?? '0 0 24 24').split(' ').map(Number)
  const scale = 24 / Math.max(w, h)
  const transform = entry.box
    ? `translate(12 12) scale(${scale}) translate(${-x - w / 2} ${-y - h / 2})`
    : undefined
  return entry.paths.map(({ d, fill }, key) => [
    'path',
    {
      d,
      key: String(key),
      stroke: 'none',
      ...(transform ? { transform } : {}),
      fill: fill ? `var(--idea-icon-color, ${fill})` : 'currentColor'
    }
  ])
}

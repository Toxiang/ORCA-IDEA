import { createElement, forwardRef } from 'react'
import { Path, Svg } from 'react-native-svg'
import createLucideIcon from 'orca:lucide-native-factory'
import actions from '../../../src/shared/theme/idea-actions.json'

export default function createIdeaActionIcon(name, fallback) {
  const action = actions[name]
  const glyph = typeof action === 'string' ? actions[action] : action
  if (!glyph) {
    return createLucideIcon(name, fallback)
  }
  const Icon = forwardRef(
    (
      {
        size = 24,
        color = 'currentColor',
        strokeWidth: _stroke,
        absoluteStrokeWidth: _absolute,
        children,
        ...props
      },
      ref
    ) =>
      createElement(
        Svg,
        {
          ...props,
          ref,
          width: size,
          height: size,
          viewBox: glyph.box ?? '0 0 24 24',
          stroke: 'none'
        },
        glyph.paths.map(({ d, fill }, index) =>
          createElement(Path, { d, key: index, fill: fill ?? color })
        ),
        children
      )
  )
  Icon.displayName = name
  return Icon
}

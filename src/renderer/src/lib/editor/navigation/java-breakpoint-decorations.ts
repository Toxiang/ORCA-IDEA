import type * as Monaco from 'monaco-editor'
import { translate as t } from '@/i18n/i18n'
import { javaBreakpointState } from '../../java-workspace/java-breakpoint-state'
import type { JavaRunView } from '../../../../../shared/java-navigation/java-run'

export function buildJavaBreakpointDecorations(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  relativePath: string,
  view: JavaRunView
): Monaco.editor.IModelDeltaDecoration[] {
  const { breakpoints, session } = view
  const marks: Monaco.editor.IModelDeltaDecoration[] = []
  for (const point of breakpoints) {
    if (point.relativePath === relativePath && point.line <= model.getLineCount()) {
      const state = javaBreakpointState(point, view)
      const label =
        state === 'pending'
          ? t('javaRun.tools.pending', 'Pending binding')
          : state === 'bound'
            ? t('javaRun.specials.bound', 'Bound')
            : state === 'disabled'
              ? '⊘'
              : state === 'muted'
                ? t('javaRun.tools.unmute', 'Enable breakpoints')
                : ''
      marks.push({
        range: new monaco.Range(point.line, 1, point.line, 1),
        options: {
          zIndex: 10,
          glyphMarginClassName: [
            'orca-java-breakpoint',
            `orca-java-breakpoint-${state}`,
            point.log ? 'orca-java-log' : ''
          ].join(' '),
          glyphMarginHoverMessage: {
            value: [
              t('javaRun.breakpoints.title', 'Breakpoints'),
              point.line,
              label,
              point.condition,
              point.hit ? `#${point.hit}` : '',
              point.log
            ]
              .filter(Boolean)
              .join(' · ')
          },
          isWholeLine: true,
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges
        }
      })
    }
  }
  const frame = session?.status === 'paused' ? session.frames[session.frame] : undefined
  if (
    frame?.relativePath === relativePath &&
    frame.line > 0 &&
    frame.line <= model.getLineCount()
  ) {
    const summary = session?.variables
      .filter((v) => v.name !== 'this')
      .slice(0, 4)
      .map((v) => `${v.name} = ${v.value.slice(0, 60)}`)
      .join('   ·   ')
    if (summary) {
      const col = model.getLineMaxColumn(frame.line)
      marks.push({
        range: new monaco.Range(frame.line, col, frame.line, col),
        options: {
          showIfCollapsed: true,
          after: {
            content: `    ${summary.replace(/[\r\n]/g, ' ')}`,
            inlineClassName: 'orca-java-inline-values'
          }
        }
      })
    }
    marks.push({
      range: new monaco.Range(frame.line, 1, frame.line, 1),
      options: { lineNumberClassName: 'orca-java-current-line' }
    })
  }
  return marks
}

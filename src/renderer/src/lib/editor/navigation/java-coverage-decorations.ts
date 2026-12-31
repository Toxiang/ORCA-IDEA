import type * as Monaco from 'monaco-editor'
import { translate as t } from '@/i18n/i18n'
import type { JavaCoverageReport } from '../../../../../shared/java-navigation/java-run'
import {
  javaCoverageLineState,
  normalizeJavaCoveragePath
} from '../../java-workspace/java-coverage-model'
import './java-coverage-markers.css'

function lineTitle(
  state: ReturnType<typeof javaCoverageLineState>,
  coveredInstructions: number,
  branchesCovered: number,
  branchesTotal: number
): string {
  const label =
    state === 'covered'
      ? t('javaRun.coverage.covered', 'Covered')
      : state === 'partial'
        ? t('javaRun.coverage.partial', 'Partially covered')
        : t('javaRun.coverage.uncovered', 'Not covered')
  return branchesTotal > 0
    ? t(
        'javaRun.coverage.lineTooltipBranches',
        '{{status}} · {{count}} covered instructions · {{covered}}/{{total}} branches covered',
        {
          status: label,
          count: coveredInstructions,
          covered: branchesCovered,
          total: branchesTotal
        }
      )
    : t('javaRun.coverage.lineTooltip', '{{status}} · {{count}} covered instructions', {
        status: label,
        count: coveredInstructions
      })
}

export function buildJavaCoverageDecorations(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  relativePath: string,
  coverage: JavaCoverageReport | undefined
): Monaco.editor.IModelDeltaDecoration[] {
  if (!coverage || coverage.stale) {
    return []
  }
  const normalized = normalizeJavaCoveragePath(relativePath)
  const file = coverage.files.find(
    (candidate) => normalizeJavaCoveragePath(candidate.relativePath) === normalized
  )
  if (!file) {
    return []
  }
  const lineCount = model.getLineCount()
  return file.lines
    .filter((line) => line.line >= 1 && line.line <= lineCount)
    .map((line) => {
      const state = javaCoverageLineState(line)
      return {
        range: new monaco.Range(line.line, 1, line.line, 1),
        options: {
          isWholeLine: true,
          className: `orca-java-coverage-line orca-java-coverage-line-${state}`,
          glyphMarginClassName: `orca-java-coverage-marker orca-java-coverage-marker-${state}`,
          glyphMarginHoverMessage: {
            value: lineTitle(
              state,
              line.coveredInstructions,
              line.branchesCovered,
              line.branchesTotal
            )
          }
        }
      }
    })
}

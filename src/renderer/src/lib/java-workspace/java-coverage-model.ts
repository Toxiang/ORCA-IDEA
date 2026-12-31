import type {
  JavaCoverageFile,
  JavaCoverageLine
} from '../../../../shared/java-navigation/java-run'

export type JavaCoverageLineState = 'covered' | 'partial' | 'uncovered'

export function javaCoverageLineState(line: JavaCoverageLine): JavaCoverageLineState {
  if (line.coveredInstructions === 0) {
    return 'uncovered'
  }
  return line.branchesCovered < line.branchesTotal ? 'partial' : 'covered'
}

export function javaCoveragePercent(covered: number, total: number): number | null {
  return total > 0 ? (covered * 100) / total : null
}

export function formatJavaCoverage(covered: number, total: number): string {
  const percent = javaCoveragePercent(covered, total)
  if (percent === null) {
    return 'n/a'
  }
  const shown = percent > 0 && percent < 1 ? '<1' : String(Math.floor(percent))
  return `${shown}% (${covered}/${total})`
}

export function javaCoverageFileNeedsAttention(file: JavaCoverageFile): boolean {
  return file.linesCovered < file.linesTotal || file.branchesCovered < file.branchesTotal
}

export function normalizeJavaCoveragePath(relativePath: string): string {
  return relativePath.replaceAll('\\', '/')
}

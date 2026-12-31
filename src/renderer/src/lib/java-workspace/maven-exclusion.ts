import { editorModelRegistry } from '@/lib/editor/monaco/editor-model-registry'
import { editorTabModelUri } from '@/components/editor/save/queue/editor-code-view-tab'
import { useAppStore } from '@/store'
import { areSameFilePaths } from '@/lib/editor/navigation/definition-candidate-ranking'

function matchDependency(xml: string, coordinate: string) {
  const [group, artifact] = coordinate.split(':')
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror') || document.doctype) {
    return false
  }
  return (
    document.querySelector('groupId')?.textContent?.trim() === group &&
    document.querySelector('artifactId')?.textContent?.trim() === artifact
  )
}
export function applyExclusion(
  worktreeId: string,
  root: string,
  filePath: string,
  direct: string,
  xml: string
) {
  const state = useAppStore.getState()
  const tab = state.openFiles.find(
    (f) =>
      f.worktreeId === worktreeId &&
      f.mode === 'edit' &&
      areSameFilePaths(f.filePath, filePath, root)
  )
  const registry = editorModelRegistry.get()
  if (!tab || tab.readOnly || !registry || state.activeWorktreeId !== worktreeId) {
    throw new Error('请先打开目标 POM')
  }
  const model = registry.editor.getModel(
    registry.Uri.parse(editorTabModelUri(state, tab, registry.Uri))
  )
  if (!model?.isAttachedToEditor()) {
    throw new Error('请先打开目标 POM')
  }
  const text = model.getValue()
  const source = new DOMParser().parseFromString(text, 'application/xml')
  const directNodes = [...source.querySelectorAll('project > dependencies > dependency')].filter(
    (node) => matchDependency(node.outerHTML, direct)
  )
  const selected = new DOMParser().parseFromString(xml, 'application/xml')
  const excluded = selected.querySelector('artifactId')?.textContent
  const group = selected.querySelector('groupId')?.textContent
  if (
    directNodes.length !== 1 ||
    [...directNodes[0].querySelectorAll('exclusion')].some(
      (el) =>
        el.querySelector('artifactId')?.textContent === excluded &&
        el.querySelector('groupId')?.textContent === group
    )
  ) {
    throw new Error('请检查直接依赖或已有的排除规则')
  }
  const masked = text.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, (m) =>
    ' '.repeat(m.length)
  )
  const candidates = [...masked.matchAll(/<dependency\s*>[\s\S]*?<\/dependency>/g)].filter((m) =>
    matchDependency(m[0], direct)
  )
  if (candidates.length !== 1) {
    throw new Error('无法唯一确定直接依赖，请手动添加排除片段')
  }
  const dep = candidates[0]
  const existing = dep[0].includes('</exclusions>')
  const tag = existing ? '</exclusions>' : '</dependency>'
  const index = dep.index + dep[0].lastIndexOf(tag)
  const snippet = existing
    ? xml.slice(xml.indexOf('<exclusion>'), xml.lastIndexOf('</exclusion>') + 12)
    : xml
  const at = model.getPositionAt(index)
  const indent = model.getLineContent(at.lineNumber).match(/^\s*/)?.[0] ?? ''
  const insert = snippet
    .split('\n')
    .map((line) => `  ${line}`)
    .join(`\n${indent}`)
  const next = `${insert}\n${indent}`
  const updated = text.slice(0, index) + next + text.slice(index)
  const parsed = new DOMParser().parseFromString(updated, 'application/xml')
  if (
    parsed.querySelector('parsererror') ||
    parsed.doctype ||
    !parsed.querySelector('project > dependencies > dependency > exclusions > exclusion')
  ) {
    throw new Error('请手动检查 POM 结构')
  }
  const pos = {
    startLineNumber: at.lineNumber,
    endLineNumber: at.lineNumber,
    startColumn: at.column,
    endColumn: at.column
  }
  model.pushStackElement()
  model.pushEditOperations([], [{ range: pos, text: next }], () => null)
  model.pushStackElement()
}

import { withParsedTree } from './tree-sitter-runtime'
export async function testAtCursor(source: string, line: number, column: number) {
  const result = await withParsedTree<string | null>(
    'java',
    source,
    (tree) => {
      const root = tree.rootNode
      const methods = root
        .descendantsOfType('method_declaration')
        .filter((node) => node !== null)
        .filter((node) => node.startPosition.row <= line - 1 && node.endPosition.row >= line - 1)
      if (!methods.length) {
        const declaration = root.namedChildren.find((c) => c?.type === 'class_declaration')
        if (declaration && declaration.childForFieldName('name')?.startPosition.row === line - 1) {
          return ''
        }
        return null
      }
      const offset = column - 1
      const method =
        methods.length === 1
          ? methods[0]
          : methods.find(
              (node) =>
                (node.startPosition.row !== line - 1 || node.startPosition.column <= offset) &&
                (node.endPosition.row !== line - 1 || node.endPosition.column >= offset)
            )
      if (!method || method.hasError || method.parent?.parent?.parent?.type !== 'program') {
        return null
      }
      const annotations =
        method.namedChildren.find((c) => c?.type === 'modifiers')?.namedChildren ?? []
      if (
        !annotations.some(
          (c) =>
            c &&
            ['annotation', 'marker_annotation'].includes(c.type) &&
            /^(Test|RepeatedTest|ParameterizedTest|TestFactory|TestTemplate)$/.test(
              c.childForFieldName('name')?.text.split('.').pop() ?? ''
            )
        )
      ) {
        return null
      }
      return method.childForFieldName('name')?.text ?? null
    },
    null
  )
  if (result === null) {
    throw new Error('未能确认测试方法。请将光标放在测试方法内，或在测试类声明行运行整类。')
  }
  return result
}

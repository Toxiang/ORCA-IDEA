import type { Node } from '@vscode/tree-sitter-wasm'
import { withParsedTree } from './tree-sitter-runtime'
import type { JavaUsageDeclaration } from './java-usage-declarations'

const TYPE_DECLARATION_KINDS: Record<string, JavaUsageDeclaration['kind']> = {
  class_declaration: 'class',
  interface_declaration: 'interface',
  annotation_type_declaration: 'interface',
  enum_declaration: 'enum',
  record_declaration: 'record'
}
const BODY_TYPES = new Set([
  'class_body',
  'interface_body',
  'enum_body',
  'enum_body_declarations',
  'annotation_type_body'
])

function namedChildren(node: Node): Node[] {
  return node.namedChildren.filter((child): child is Node => child !== null)
}

function declarationNameNode(node: Node): Node | null {
  return (
    node.childForFieldName('name') ??
    namedChildren(node).find((child) => child.type === 'identifier') ??
    null
  )
}

function readPackageName(root: Node): string {
  for (const child of namedChildren(root)) {
    if (child.type !== 'package_declaration') {
      continue
    }
    const name =
      child.childForFieldName('name') ??
      namedChildren(child).find(
        (part) => part.type === 'scoped_identifier' || part.type === 'identifier'
      )
    return name?.text.trim() ?? ''
  }
  return ''
}

function typeBodyNode(node: Node): Node | null {
  const body = node.childForFieldName('body')
  if (body) {
    return body
  }
  return namedChildren(node).find((child) => BODY_TYPES.has(child.type)) ?? null
}

function modifierWords(node: Node): Set<string> {
  const modifiers = namedChildren(node).find((child) => child.type === 'modifiers')
  return new Set(
    modifiers?.children.filter((child): child is Node => child !== null).map((child) => child.type)
  )
}

function ownerName(packageName: string, typePath: readonly string[]): string {
  return packageName ? [packageName, ...typePath].join('.') : typePath.join('.')
}

function addDeclaration(
  out: JavaUsageDeclaration[],
  node: Node,
  kind: JavaUsageDeclaration['kind'],
  owner: string
): void {
  const nameNode = declarationNameNode(node)
  if (!nameNode || !nameNode.text) {
    return
  }
  out.push({
    name: nameNode.text,
    line: nameNode.startPosition.row + 1,
    column: nameNode.startPosition.column + 1,
    kind,
    owner
  })
}

function addFieldDeclarations(
  out: JavaUsageDeclaration[],
  fieldNode: Node,
  kind: 'field' | 'constant',
  owner: string
): void {
  let declarators = namedChildren(fieldNode).filter((child) => child.type === 'variable_declarator')
  if (declarators.length === 0) {
    const single = fieldNode.childForFieldName('declarator')
    if (single) {
      declarators = [single]
    }
  }
  for (const declarator of declarators) {
    addDeclaration(out, declarator, kind, owner)
  }
}

function collectBodyMembers(
  container: Node,
  enclosingType: Node,
  typePath: readonly string[],
  packageName: string,
  out: JavaUsageDeclaration[]
): void {
  const owner = ownerName(packageName, typePath)
  const interfaceLike =
    enclosingType.type === 'interface_declaration' ||
    enclosingType.type === 'annotation_type_declaration'
  for (const member of namedChildren(container)) {
    const typeKind = TYPE_DECLARATION_KINDS[member.type]
    if (typeKind) {
      collectTypeDeclaration(member, typeKind, typePath, packageName, out)
      continue
    }
    if (member.type === 'enum_body_declarations') {
      collectBodyMembers(member, enclosingType, typePath, packageName, out)
      continue
    }
    if (member.type === 'field_declaration' || member.type === 'constant_declaration') {
      const modifiers = modifierWords(member)
      const constant =
        member.type === 'constant_declaration' ||
        interfaceLike ||
        (modifiers.has('static') && modifiers.has('final'))
      addFieldDeclarations(out, member, constant ? 'constant' : 'field', owner)
      continue
    }
    if (
      member.type === 'method_declaration' ||
      member.type === 'annotation_type_element_declaration'
    ) {
      addDeclaration(out, member, 'method', owner)
      continue
    }
    if (
      member.type === 'constructor_declaration' ||
      member.type === 'compact_constructor_declaration'
    ) {
      addDeclaration(out, member, 'constructor', owner)
      continue
    }
    if (member.type === 'enum_constant') {
      addDeclaration(out, member, 'constant', owner)
    }
  }
}

function collectTypeDeclaration(
  typeNode: Node,
  kind: JavaUsageDeclaration['kind'],
  parentTypePath: readonly string[],
  packageName: string,
  out: JavaUsageDeclaration[]
): void {
  const nameNode = declarationNameNode(typeNode)
  if (!nameNode || !nameNode.text) {
    return
  }
  const typePath = [...parentTypePath, nameNode.text]
  out.push({
    name: nameNode.text,
    line: nameNode.startPosition.row + 1,
    column: nameNode.startPosition.column + 1,
    kind,
    owner: ownerName(packageName, typePath)
  })
  const body = typeBodyNode(typeNode)
  if (body) {
    collectBodyMembers(body, typeNode, typePath, packageName, out)
  }
}

export async function findJavaUsageDeclarationsInText(
  sourceText: string
): Promise<JavaUsageDeclaration[]> {
  if (!sourceText.trim()) {
    return []
  }
  return withParsedTree(
    'java',
    sourceText,
    (tree) => {
      const packageName = readPackageName(tree.rootNode)
      const out: JavaUsageDeclaration[] = []
      for (const child of namedChildren(tree.rootNode)) {
        const kind = TYPE_DECLARATION_KINDS[child.type]
        if (kind) {
          collectTypeDeclaration(child, kind, [], packageName, out)
        }
      }
      return out.sort((a, b) => a.line - b.line || a.column - b.column)
    },
    []
  )
}

const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24">${body}</svg>`

const FOLDER_CLOSED =
  'M10 4H4c-1.11 0-2 .89-2 2v12c0 1.097.903 2 2 2h16c1.097 0 2-.903 2-2V8a2 2 0 0 0-2-2h-8z'
const FOLDER_OPEN =
  'M20 18H4V8h16m0-2h-8l-2-2H4c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2'

function folderIcon(folderPath: string, folderColor: string, overlay: string): string {
  return svg(`<path fill="${folderColor}" d="${folderPath}"/>${overlay}`)
}

const ORCA_WAVE =
  '<path fill="#E7E3AC" d="M10 14.5c1.3-1.5 3-2 4.8-1.3l1.2-.8-.3 1.6c.5.4.9 1 1.1 1.7-1-.3-1.9-.2-2.8.4-1.1.7-2.5.5-3.5-.1l-.7.7-.8-.9 1-1.3Z"/>'
const WORKTREE_OVERLAY =
  '<path fill="#89DDFF" d="M13 12h2v6h-2zM15.5 12h3v2.5h-3zM15.5 15.5h3v3h-3z"/>'
const SKILL_OVERLAY =
  '<path fill="#E1BEE7" d="m16 11 1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1 1-2.4Z"/>'
const AGENT_OVERLAY =
  '<rect x="12.2" y="12.4" width="6.8" height="5.6" rx="1.5" fill="#B2DFDB"/><circle cx="14.3" cy="15.2" r=".9" fill="#00897B"/><circle cx="16.9" cy="15.2" r=".9" fill="#00897B"/><path stroke="#B2DFDB" stroke-width="1.2" stroke-linecap="round" d="M15.6 12.4v-1.8"/>'
const PLUGIN_OVERLAY =
  '<path fill="#FFE0B2" d="M13.5 12h2v2.2h2V12h2v2.2h-1v2.3h-1v2h-2v-2h-1v-2.3h-1V12Z"/>'

const ORCA_ICON_SVGS: readonly string[] = [
  svg(
    '<path fill="#4A75A2" d="M6 2h7l5 5v15H6z"/><path fill="#8EC1FF" d="M13 2v5h5z"/><path fill="#E7E3AC" fill-rule="evenodd" d="M12 9.5 16.5 12v5L12 19.5 7.5 17v-5L12 9.5Zm0 2.1L9.6 13v3l2.4 1.2 2.4-1.2v-3L12 11.6Z"/><path fill="#161C2D" d="M11.2 15.8c1.1-1.3 2.6-1.6 4.1-1l1-.7-.2 1.4c.5.4.8.9 1 1.6-.9-.2-1.7-.1-2.5.4-.9.6-2.1.5-3-.1l-.6.6-.7-.8.9-1.4Z"/>'
  ),
  svg(
    '<path fill="#7E57C2" d="M6 2h7l5 5v15H6z"/><path fill="#B39DDB" d="M13 2v5h5z"/><path fill="#FFE082" d="m12 9 1.2 2.6L16 13l-2.8 1.4L12 17l-1.2-2.6L8 13l2.8-1.4L12 9Z"/>'
  ),
  svg(
    '<path fill="#00897B" d="M6 2h7l5 5v15H6z"/><path fill="#4DB6AC" d="M13 2v5h5z"/><path stroke="#E0F2F1" stroke-width="1.2" stroke-linecap="round" d="M12 9.2v2"/><rect x="7.5" y="11.2" width="9" height="6.5" rx="1.5" fill="#E0F2F1"/><circle cx="10.5" cy="14.2" r=".9" fill="#00897B"/><circle cx="13.5" cy="14.2" r=".9" fill="#00897B"/>'
  ),
  svg(
    '<path fill="#4A75A2" d="M6 2h7l5 5v15H6z"/><path fill="#8EC1FF" d="M13 2v5h5z"/><path fill="#E7E3AC" d="M8.5 15.5c1.4-1.7 3.3-2.2 5.3-1.4l1.6-1-.3 1.9c.6.5 1 1.2 1.2 2-1.1-.3-2.1-.2-3 .4-1.3.8-2.8.6-3.9-.1l-.9.9-1-1.1 1-1.6Z"/>'
  ),
  folderIcon(FOLDER_CLOSED, '#5C6BC0', ORCA_WAVE),
  folderIcon(FOLDER_CLOSED, '#3949AB', WORKTREE_OVERLAY),
  folderIcon(FOLDER_CLOSED, '#7E57C2', SKILL_OVERLAY),
  folderIcon(FOLDER_CLOSED, '#00897B', AGENT_OVERLAY),
  folderIcon(FOLDER_CLOSED, '#EF6C00', PLUGIN_OVERLAY),
  folderIcon(FOLDER_OPEN, '#5C6BC0', ORCA_WAVE),
  folderIcon(FOLDER_OPEN, '#3949AB', WORKTREE_OVERLAY),
  folderIcon(FOLDER_OPEN, '#7E57C2', SKILL_OVERLAY),
  folderIcon(FOLDER_OPEN, '#00897B', AGENT_OVERLAY),
  folderIcon(FOLDER_OPEN, '#EF6C00', PLUGIN_OVERLAY)
]

export const BUILTIN_ORCA_ICON_SVGS: readonly string[] = ORCA_ICON_SVGS

export const BUILTIN_ORCA_FILE_NAMES: Readonly<Record<string, number>> = {
  'orca-plugin.json': 0,
  'skill.md': 1,
  'agents.md': 2,
  'claude.md': 2,
  'gemini.md': 2,
  'orca.json': 3
}

export const BUILTIN_ORCA_FILE_EXTENSIONS: Readonly<Record<string, number>> = {
  orca: 3
}

export const BUILTIN_ORCA_FOLDER_NAMES: Readonly<Record<string, number>> = {
  '.orca': 4,
  worktrees: 5,
  '.worktrees': 5,
  skills: 6,
  '.agents': 7,
  agents: 7,
  '.claude': 7,
  plugins: 8
}

export const BUILTIN_ORCA_FOLDER_NAMES_EXPANDED: Readonly<Record<string, number>> = {
  '.orca': 9,
  worktrees: 10,
  '.worktrees': 10,
  skills: 11,
  '.agents': 12,
  agents: 12,
  '.claude': 12,
  plugins: 13
}

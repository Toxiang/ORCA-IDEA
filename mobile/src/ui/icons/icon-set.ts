import type { IconSvgObject } from '@hugeicons/core-free-icons/types'
import actions from '../../../../src/shared/theme/idea-actions.json'

type Action = { box?: string; paths: { d: string }[] }
const glyphs: Record<string, Action | string> = actions
function icon(name: keyof typeof actions): IconSvgObject {
  const entry = glyphs[name]
  const glyph = typeof entry === 'string' ? glyphs[entry] : entry
  if (!glyph || typeof glyph === 'string') {
    throw new Error(`Missing action icon ${name}`)
  }
  const [x = 0, y = 0, w = 24, h = 24] = (glyph.box ?? '0 0 24 24').split(' ').map(Number)
  const transform = `translate(12 12) scale(${24 / Math.max(w, h)}) translate(${-x - w / 2} ${-y - h / 2})`
  return glyph.paths.map(
    ({ d }) => ['path', { d, stroke: 'none', fill: 'currentColor', transform }] as const
  )
}
export const Home01Icon = icon('House')
export const Search01Icon = icon('Search')
export const Settings01Icon = icon('Settings')
export const Add01Icon = icon('Plus')
export const MoreHorizontalIcon = icon('Ellipsis')
export const Cancel01Icon = icon('X')
export const ArrowLeft01Icon = icon('ChevronLeft')
export const ArrowRight01Icon = icon('ChevronRight')
export const Tick02Icon = icon('Check')
export const Notification01Icon = icon('Bell')
export const UserIcon = icon('UserRound')
export const CommandLineIcon = icon('SquareTerminal')
export const Folder01Icon = icon('Folder')
export const File02Icon = icon('File')
export const GitBranchIcon = icon('GitBranch')
export const GitPullRequestIcon = icon('GitPullRequest')
export const GitMergeIcon = icon('GitMerge')
export const BubbleChatIcon = icon('MessageSquare')
export const Mic01Icon = icon('Mic')
export const SentIcon = icon('Send')
export const StopIcon = icon('Square')
export const PlayIcon = icon('Play')
export const Refresh01Icon = icon('RefreshCw')
export const Delete02Icon = icon('Trash2')
export const PencilEdit02Icon = icon('Pencil')
export const Copy01Icon = icon('Copy')
export const Share03Icon = icon('Share')
export const Link01Icon = icon('Link')
export const FilterIcon = icon('ListFilter')
export const Sorting05Icon = icon('ArrowDownUp')
export const SlidersHorizontalIcon = icon('SlidersHorizontal')
export const Calendar03Icon = icon('Calendar')
export const Clock01Icon = icon('Clock')
export const Alert02Icon = icon('TriangleAlert')
export const InformationCircleIcon = icon('Info')
export const CheckmarkCircle02Icon = icon('CircleCheck')
export const CancelCircleIcon = icon('CircleX')
export const ViewIcon = icon('Eye')
export const SquareLock02Icon = icon('Lock')
export const LaptopIcon = icon('Laptop')
export const RoboticIcon = icon('Bot')
export const SparklesIcon = icon('Sparkles')
export const StarIcon = icon('Star')
export const PinIcon = icon('Pin')
export const ArchiveIcon = icon('Archive')
export const Download01Icon = icon('Download')
export const Upload01Icon = icon('Upload')
export const CloudIcon = icon('Cloud')
export const Wifi01Icon = icon('Wifi')
export const WifiOff01Icon = icon('WifiOff')
export const Sun03Icon = icon('Sun')
export const Moon02Icon = icon('Moon')
export const ArrowUp02Icon = icon('ArrowUp')
export const ArrowDown01Icon = icon('ChevronDown')

import { createLucideIcon } from 'lucide-react'
import { actionPaths } from './paths'

const blue = 'var(--git-decoration-renamed)'
const teal = 'var(--git-decoration-modified)'
const green = 'var(--git-decoration-added)'

export const LocalBranches = createLucideIcon(
  'local-branches',
  actionPaths({
    paths: [
      {
        fill: blue,
        d: 'M4 3h16a2 2 0 0 1 2 2v11H2V5a2 2 0 0 1 2-2Zm1 3v7h14V6ZM0 18h24v1a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2Z'
      }
    ]
  })
)

export const RemoteBranches = createLucideIcon(
  'remote-branches',
  actionPaths({
    paths: [
      {
        fill: teal,
        d: 'M6 20a6 6 0 0 1-1-11.92A7.5 7.5 0 0 1 19.4 10 5 5 0 0 1 19 20Zm5-4h2v-4h3l-4-5-4 5h3Z'
      }
    ]
  })
)

export const GitRemote = createLucideIcon(
  'git-remote',
  actionPaths({ paths: [{ fill: teal, d: 'M2 3h20v8H2Zm3 3v2h3V6Zm-3 7h20v8H2Zm3 3v2h3v-2Z' }] })
)

export const CheckedOutBranch = createLucideIcon(
  'checked-out-branch',
  actionPaths({
    paths: [
      {
        fill: blue,
        d: 'M4 8a3.5 3.5 0 1 1 3 0v3c4-1 8 0 9-3a3.5 3.5 0 1 1 3 0c-1 6-10 4-12 7v1a3.5 3.5 0 1 1-3 0Z'
      },
      { fill: green, d: 'm10 18 2-2 3 3 6-7 2 2-8 9Z' }
    ]
  })
)

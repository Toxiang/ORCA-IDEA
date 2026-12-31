import type {
  WorkspaceGitRequest,
  WorkspaceGitResult
} from '../../../../shared/git/commands/workspace-git-tool'
import { gitExecFileAsync } from '../../command-runner/git-exec-file'
import {
  gitOptionsForWorktree,
  type GitRuntimeOptions
} from '../../command-runner/git-runtime-options'
import { invalidateGitReadCaches } from '../git-read-cache-invalidation'
import { readOperationInProgress } from './git-conflict-operation'

export async function workspaceGitTool(
  path: string,
  { tool, run }: WorkspaceGitRequest,
  options: GitRuntimeOptions
): Promise<WorkspaceGitResult> {
  const exec = async (...args: string[]) =>
    (
      await gitExecFileAsync(args, {
        ...gitOptionsForWorktree(path, options),
        maxBuffer: 2 * 1024 * 1024
      })
    ).stdout
  const head = (await exec('rev-parse', '--verify', 'HEAD')).trim()
  const stashes = () => exec('stash', 'list', '-n', '50', '--format=%H%x09%gs')
  if (!run) {
    const text =
      tool === 'patch'
        ? await exec('diff', '--no-ext-diff', '--no-textconv', '--binary', 'HEAD', '--')
        : tool === 'unstash'
          ? await stashes()
          : tool === 'remotes'
            ? await exec('remote')
            : tool === 'amend'
              ? await exec('log', '-1', '--format=%B', 'HEAD')
              : ''
    return { head, text }
  }
  const { value, url } = run
  if (typeof value !== 'string' || !value.trim() || value.includes('\0') || value.length > 16000) {
    throw new Error('Invalid Git input')
  }
  if (head !== run.expectedHead || (await readOperationInProgress(path, options))) {
    throw new Error('HEAD changed or an operation is in progress. Refresh and try again.')
  }
  const ref = async () => {
    if (!/^[\p{L}\p{N}_][\p{L}\p{N}_./-]*$/u.test(value)) {
      throw new Error('Use a branch, tag or commit ID')
    }
    return (await exec('rev-parse', '--verify', `${value}^{commit}`)).trim()
  }
  const clean = async () => {
    if (await exec('status', '--porcelain', '--untracked-files=normal')) {
      throw new Error('Commit or stash changes first')
    }
  }
  try {
    switch (tool) {
      case 'tag':
        if (value.startsWith('-')) {
          throw new Error('Invalid tag')
        }
        await exec('check-ref-format', `refs/tags/${value}`)
        await exec('tag', '--', value, head)
        break
      case 'checkout':
        await clean()
        await exec('switch', '--detach', await ref())
        break
      case 'merge':
        await clean()
        await exec('merge', '--ff-only', '--no-edit', await ref())
        break
      case 'reset': {
        if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value)) {
          throw new Error('Enter the full commit ID')
        }
        const target = await ref()
        await exec('merge-base', '--is-ancestor', target, head)
        await exec('reset', '--soft', target)
        break
      }
      case 'amend':
        await exec('commit', '--amend', '-m', value)
        break
      case 'stash':
        if (!(await exec('status', '--porcelain', '--untracked-files=normal'))) {
          throw new Error('No changes to stash')
        }
        await exec('stash', 'push', '--include-untracked', '-m', value)
        break
      case 'unstash':
        if (!(await stashes()).split('\n').some((line) => line.split('\t')[0] === value)) {
          throw new Error('Stash no longer available')
        }
        await clean()
        await exec('stash', 'apply', '--index', value)
        break
      case 'remotes': {
        if (
          !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(value) ||
          typeof url !== 'string' ||
          !/^https:\/\//i.test(url) ||
          /\s/.test(url)
        ) {
          throw new Error('Use a remote name and HTTPS URL')
        }
        const parsed = new URL(url)
        if (parsed.username || parsed.password || parsed.search || parsed.hash) {
          throw new Error('Use a URL without credentials or parameters')
        }
        await exec('remote', 'add', value, parsed.toString())
        break
      }
      default:
        throw new Error('Unsupported Git operation')
    }
    return { head, text: '' }
  } finally {
    invalidateGitReadCaches()
  }
}

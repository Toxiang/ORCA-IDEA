import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gitPull, gitPush } from './remote'

describe('plain Push preserves existing tracking config (real Git)', () => {
  const roots: string[] = []

  afterEach(() => {
    vi.unstubAllEnvs()
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  function createRepoEnv() {
    const root = mkdtempSync(join(tmpdir(), 'orca-push-tracking-'))
    roots.push(root)
    const noGlobalConfig = join(root, 'no-global-gitconfig')
    vi.stubEnv('GIT_CONFIG_GLOBAL', noGlobalConfig)
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
    const env = {
      ...process.env,
      HOME: root,
      GIT_CONFIG_GLOBAL: noGlobalConfig,
      GIT_CONFIG_NOSYSTEM: '1'
    }
    const gitIn = (cwd: string, ...args: string[]): string =>
      execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        env,
        stdio: ['ignore', 'pipe', 'pipe']
      }).trim()
    const configRepo = (cwd: string): void => {
      for (const [key, value] of [
        ['user.name', 'Orca Test'],
        ['user.email', 'orca@example.test'],
        ['commit.gpgSign', 'false'],
        ['core.autocrlf', 'false']
      ]) {
        gitIn(cwd, 'config', key, value)
      }
    }
    const commitFile = (cwd: string, name: string, content: string): void => {
      writeFileSync(join(cwd, name), content)
      gitIn(cwd, 'add', name)
      gitIn(cwd, 'commit', '-q', '-m', name)
    }
    const initBare = (name: string, branch = 'topic'): string => {
      const bare = join(root, `${name}.git`)
      execFileSync('git', ['init', '-q', '--bare', '-b', branch, bare], { env })
      return bare
    }
    const remoteTip = (bare: string, branch = 'topic'): string | null =>
      gitIn(bare, 'for-each-ref', '--format=%(objectname)', `refs/heads/${branch}`).trim() || null
    return { root, env, gitIn, configRepo, commitFile, initBare, remoteTip }
  }

  it.each([
    {
      label: 'branch.pushRemote, existing fork branch',
      pushConfig: 'branch.topic.pushRemote',
      forkHasTopic: true
    },
    {
      label: 'branch.pushRemote, first write to fork branch',
      pushConfig: 'branch.topic.pushRemote',
      forkHasTopic: false
    },
    {
      label: 'remote.pushDefault, existing fork branch',
      pushConfig: 'remote.pushDefault',
      forkHasTopic: true
    },
    {
      label: 'remote.pushDefault, first write to fork branch',
      pushConfig: 'remote.pushDefault',
      forkHasTopic: false
    }
  ])(
    'Pull upstream -> Push fork -> Pull upstream keeps tracking and branches ($label)',
    async ({ pushConfig, forkHasTopic }) => {
      const { root, gitIn, configRepo, commitFile, initBare, remoteTip } = createRepoEnv()
      const upstreamBare = initBare('upstream')
      const forkBare = initBare('fork')
      const repo = join(root, 'repo')
      gitIn(root, 'init', '-q', '-b', 'topic', repo)
      configRepo(repo)
      commitFile(repo, 'base.txt', 'base\n')
      gitIn(repo, 'remote', 'add', 'upstream', upstreamBare)
      gitIn(repo, 'push', '-q', '-u', 'upstream', 'topic')
      gitIn(repo, 'remote', 'add', 'fork', forkBare)
      if (forkHasTopic) {
        gitIn(repo, 'push', '-q', 'fork', 'topic')
      }
      gitIn(repo, 'config', pushConfig, 'fork')

      const tracking = () => ({
        remote: gitIn(repo, 'config', '--get', 'branch.topic.remote'),
        merge: gitIn(repo, 'config', '--get', 'branch.topic.merge')
      })
      expect(tracking()).toEqual({ remote: 'upstream', merge: 'refs/heads/topic' })

      const peer = join(root, 'peer')
      gitIn(root, 'clone', '-q', upstreamBare, peer)
      configRepo(peer)
      gitIn(peer, 'checkout', '-q', 'topic')

      commitFile(peer, 'upstream-1.txt', 'upstream one\n')
      gitIn(peer, 'push', '-q', 'origin', 'topic')
      await gitPull(repo)
      expect(existsSync(join(repo, 'upstream-1.txt'))).toBe(true)
      expect(tracking()).toEqual({ remote: 'upstream', merge: 'refs/heads/topic' })

      commitFile(repo, 'local.txt', 'local\n')
      const localTip = gitIn(repo, 'rev-parse', 'HEAD')
      const upstreamTipBeforePush = remoteTip(upstreamBare)
      await gitPush(repo)
      expect(remoteTip(forkBare)).toBe(localTip)
      expect(remoteTip(upstreamBare)).toBe(upstreamTipBeforePush)
      expect(tracking()).toEqual({ remote: 'upstream', merge: 'refs/heads/topic' })

      commitFile(peer, 'upstream-2.txt', 'upstream two\n')
      gitIn(peer, 'push', '-q', 'origin', 'topic')
      const upstreamTipAfterSecondPush = remoteTip(upstreamBare)
      await gitPull(repo)
      expect(existsSync(join(repo, 'upstream-2.txt'))).toBe(true)
      expect(tracking()).toEqual({ remote: 'upstream', merge: 'refs/heads/topic' })
      expect(remoteTip(upstreamBare)).toBe(upstreamTipAfterSecondPush)
      expect(remoteTip(forkBare)).toBe(localTip)
    }
  )

  it('establishes tracking when publishing a branch without upstream', async () => {
    const { root, gitIn, configRepo, commitFile, initBare, remoteTip } = createRepoEnv()
    const forkBare = initBare('fork')
    const repo = join(root, 'repo')
    gitIn(root, 'init', '-q', '-b', 'topic', repo)
    configRepo(repo)
    commitFile(repo, 'base.txt', 'base\n')
    gitIn(repo, 'remote', 'add', 'origin', forkBare)
    const head = gitIn(repo, 'rev-parse', 'HEAD')

    expect(() => gitIn(repo, 'config', '--get', 'branch.topic.remote')).toThrow()
    await gitPush(repo)
    expect(gitIn(repo, 'config', '--get', 'branch.topic.remote')).toBe('origin')
    expect(gitIn(repo, 'config', '--get', 'branch.topic.merge')).toBe('refs/heads/topic')
    expect(remoteTip(forkBare)).toBe(head)
  })

  it('keeps explicit fork/PR push target binding behavior', async () => {
    const { root, gitIn, configRepo, commitFile, initBare, remoteTip } = createRepoEnv()
    const upstreamBare = initBare('upstream')
    const forkBare = initBare('fork')
    const repo = join(root, 'repo')
    gitIn(root, 'init', '-q', '-b', 'topic', repo)
    configRepo(repo)
    commitFile(repo, 'base.txt', 'base\n')
    gitIn(repo, 'remote', 'add', 'upstream', upstreamBare)
    gitIn(repo, 'push', '-q', '-u', 'upstream', 'topic')
    gitIn(repo, 'remote', 'add', 'fork', forkBare)
    gitIn(repo, 'config', 'branch.topic.pushRemote', 'fork')
    commitFile(repo, 'local.txt', 'local\n')
    const localTip = gitIn(repo, 'rev-parse', 'HEAD')
    const upstreamTip = remoteTip(upstreamBare)

    await gitPush(repo, false, { remoteName: 'fork', branchName: 'topic' })
    expect(remoteTip(forkBare)).toBe(localTip)
    expect(remoteTip(upstreamBare)).toBe(upstreamTip)
    expect(gitIn(repo, 'config', '--get', 'branch.topic.remote')).toBe('fork')
    expect(gitIn(repo, 'config', '--get', 'branch.topic.merge')).toBe('refs/heads/topic')
  })
})

import type * as Monaco from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { areSameFilePaths, mapWithBoundedConcurrency } from './definition-candidate-ranking'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import type { SemanticNavigationTarget } from './java-semantic-query'
import type {
  JavaClickNavigationCandidate,
  JavaClickNavigationPreviewStatus
} from './java-click-navigation-store'

export const JAVA_NAVIGATION_PREVIEW_READ_CONCURRENCY = 4

export type JavaNavigationPreviewUpdate = {
  id: string
  lineText: string
  signature: string
  previewStatus: 'loaded' | 'unavailable'
}

type PreviewFileGroup = {
  filePath: string
  relativePath: string
  candidates: JavaClickNavigationCandidate[]
}

function normalizeSignature(line: string, fallback: string): string {
  const trimmed = line.trim().replace(/\s+/g, ' ')
  if (!trimmed) {
    return fallback
  }
  return trimmed.length > 160 ? `${trimmed.slice(0, 159)}…` : trimmed
}

function modelLineText(model: Monaco.editor.ITextModel, line: number): string | null {
  return line >= 1 && line <= model.getLineCount() ? model.getLineContent(line) : null
}

function targetIsSameFile(
  model: Monaco.editor.ITextModel,
  ctx: ResolvedEditorNavContext | null,
  target: SemanticNavigationTarget
): boolean {
  return (
    areSameFilePaths(target.filePath, ctx?.filePath ?? model.uri.path, ctx?.worktreePath) ||
    areSameFilePaths(target.relativePath, ctx?.relativePath ?? model.uri.path, ctx?.worktreePath)
  )
}

function findOpenDraftBuffer(
  ctx: ResolvedEditorNavContext | null,
  target: SemanticNavigationTarget
): { fileId: string; draft: string } | null {
  if (!ctx) {
    return null
  }
  const state = useAppStore.getState()
  for (const file of state.openFiles) {
    if (file.mode !== 'edit' || file.worktreeId !== ctx.worktreeId) {
      continue
    }
    if (
      !areSameFilePaths(file.filePath, target.filePath, ctx.worktreePath) &&
      !areSameFilePaths(file.relativePath, target.relativePath, ctx.worktreePath)
    ) {
      continue
    }
    const draft = state.editorDrafts[file.id]
    if (draft !== undefined) {
      return { fileId: file.id, draft }
    }
  }
  return null
}

function splitDraftLines(draft: string): string[] | null {
  return draft.length > MAX_PARSE_BYTES ? null : draft.split(/\r?\n/)
}

export function buildJavaClickCandidates(input: {
  model: Monaco.editor.ITextModel
  ctx: ResolvedEditorNavContext | null
  targets: readonly SemanticNavigationTarget[]
  symbolName: string
  token?: Monaco.CancellationToken
}): JavaClickNavigationCandidate[] {
  const { model, ctx, targets, symbolName, token } = input
  if (token?.isCancellationRequested) {
    return []
  }
  const draftLineCache = new Map<string, string[] | null>()
  const draftLineFor = (fileId: string, draft: string, line: number): string | null => {
    let lines = draftLineCache.get(fileId)
    if (lines === undefined) {
      lines = splitDraftLines(draft)
      draftLineCache.set(fileId, lines)
    }
    return lines !== null && line >= 1 && line <= lines.length ? lines[line - 1]! : null
  }
  return targets.map((target) => {
    const sameFile = targetIsSameFile(model, ctx, target)
    const draftFile = sameFile ? null : findOpenDraftBuffer(ctx, target)
    let liveLine = sameFile ? modelLineText(model, target.line) : null
    if (draftFile) {
      liveLine = draftLineFor(draftFile.fileId, draftFile.draft, target.line)
    }
    let lineText = ''
    let previewStatus: JavaClickNavigationPreviewStatus
    if (target.springLabel) {
      lineText = target.springLabel
      previewStatus = 'loaded'
    } else if (liveLine !== null) {
      lineText = liveLine
      previewStatus = 'loaded'
    } else if (sameFile || draftFile || !ctx) {
      previewStatus = 'unavailable'
    } else {
      previewStatus = 'pending'
    }
    return {
      ...target,
      // Path + full range row key, matching OpenIDEA UsagesPopup.tsx getKey pattern.
      id: `${target.filePath}:${target.line}:${target.column}:${target.endLine}:${target.endColumn}`,
      signature: normalizeSignature(lineText, symbolName),
      symbolName,
      lineText,
      previewStatus
    }
  })
}

export function applyJavaNavigationPreviewUpdates(
  candidates: readonly JavaClickNavigationCandidate[],
  updates: readonly JavaNavigationPreviewUpdate[]
): JavaClickNavigationCandidate[] | null {
  if (updates.length === 0) {
    return null
  }
  const byId = new Map(updates.map((update) => [update.id, update]))
  let changed = false
  const next = candidates.map((candidate) => {
    const update = byId.get(candidate.id)
    if (!update) {
      return candidate
    }
    if (
      candidate.previewStatus === update.previewStatus &&
      candidate.lineText === update.lineText
    ) {
      return candidate
    }
    changed = true
    return {
      ...candidate,
      lineText: update.lineText,
      signature: update.signature,
      previewStatus: update.previewStatus
    }
  })
  return changed ? next : null
}

function groupPendingByFile(
  candidates: readonly JavaClickNavigationCandidate[],
  worktreePath: string | undefined
): PreviewFileGroup[] {
  const groups: PreviewFileGroup[] = []
  for (const candidate of candidates) {
    if (candidate.previewStatus !== 'pending') {
      continue
    }
    let group = groups.find(
      (existing) =>
        areSameFilePaths(existing.filePath, candidate.filePath, worktreePath) ||
        areSameFilePaths(existing.relativePath, candidate.relativePath, worktreePath)
    )
    if (!group) {
      group = {
        filePath: candidate.filePath,
        relativePath: candidate.relativePath,
        candidates: []
      }
      groups.push(group)
    }
    group.candidates.push(candidate)
  }
  return groups
}

async function readGroupLines(
  group: PreviewFileGroup,
  ctx: ResolvedEditorNavContext | null
): Promise<string[] | null> {
  if (!ctx) {
    return null
  }
  const cached = ctx.readCache.get(group.filePath)
  if (cached !== undefined) {
    if (cached.length > MAX_PARSE_BYTES) {
      ctx.readCache.delete(group.filePath)
      return null
    }
    return cached.split(/\r?\n/)
  }
  let result: { content: string; isBinary?: boolean } | null
  try {
    result = await ctx.host.readFile(group.filePath)
  } catch {
    return null
  }
  if (!result || result.isBinary) {
    return null
  }
  if (result.content.length > MAX_PARSE_BYTES) {
    ctx.readCache.delete(group.filePath)
    return null
  }
  return result.content.split(/\r?\n/)
}

export async function hydrateJavaClickCandidatePreviews(input: {
  ctx: ResolvedEditorNavContext | null
  candidates: readonly JavaClickNavigationCandidate[]
  symbolName: string
  token: Monaco.CancellationToken
  onUpdates: (updates: readonly JavaNavigationPreviewUpdate[]) => void
}): Promise<void> {
  const { ctx, candidates, symbolName, token, onUpdates } = input
  if (token.isCancellationRequested) {
    return
  }
  const groups = groupPendingByFile(candidates, ctx?.worktreePath)
  if (groups.length === 0) {
    return
  }
  await mapWithBoundedConcurrency(
    groups,
    JAVA_NAVIGATION_PREVIEW_READ_CONCURRENCY,
    async (group) => {
      if (token.isCancellationRequested) {
        return
      }
      const lines = await readGroupLines(group, ctx)
      if (token.isCancellationRequested) {
        return
      }
      const updates = group.candidates.map((candidate): JavaNavigationPreviewUpdate => {
        const hasLine = lines !== null && candidate.line >= 1 && candidate.line <= lines.length
        const lineText = hasLine ? lines[candidate.line - 1]! : ''
        return {
          id: candidate.id,
          lineText,
          signature: normalizeSignature(hasLine ? lineText : '', symbolName),
          previewStatus: hasLine ? 'loaded' : 'unavailable'
        }
      })
      onUpdates(updates)
    }
  )
}

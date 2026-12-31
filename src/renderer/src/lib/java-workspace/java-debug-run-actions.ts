import { toast } from 'sonner'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type {
  JavaControl,
  JavaDebugModifyInput,
  JavaDebugModifyResult,
  JavaRunApi,
  JavaRunView,
  JavaVariablePage
} from '../../../../shared/java-navigation/java-run'
import {
  loadFieldWatchpoints,
  loadMethodBreakpoints,
  loadPinnedFields,
  objectMarkKey,
  pinnedFieldKey,
  saveFieldWatchpoints,
  saveMethodBreakpoints,
  savePinnedFields
} from './java-debug-persistence'

type DebugScope = Pick<JavaControl, 'worktreeId' | 'projectRoot' | 'executionHostId'>
type DebugQueryArgs =
  | { action: 'expand'; ref: number; offset: number }
  | { action: 'evaluate'; expression: string }

export function createJavaDebugActions(context: {
  key: string
  getView: () => JavaRunView
  set: (patch: Partial<JavaRunView>) => void
  pushConfig: () => void
}) {
  const { key, getView, set, pushConfig } = context
  return {
    fieldWatchpoints: loadFieldWatchpoints(key),
    methodBreakpoints: loadMethodBreakpoints(key),
    objectMarks: {} as Record<string, string>,
    pinnedFields: loadPinnedFields(key),
    addFieldWatchpoint(point: Omit<JavaRunView['fieldWatchpoints'][number], 'id'>) {
      const view = getView()
      if (view.fieldWatchpoints.length >= 64) {
        toast.error('最多设置 64 个字段监视')
        return
      }
      const next = [...view.fieldWatchpoints, { ...point, id: createNonSecureContextUuid() }]
      set({ fieldWatchpoints: next })
      saveFieldWatchpoints(key, next)
      pushConfig()
    },
    removeFieldWatchpoint(id: string) {
      const next = getView().fieldWatchpoints.filter((point) => point.id !== id)
      set({ fieldWatchpoints: next })
      saveFieldWatchpoints(key, next)
      pushConfig()
    },
    addMethodBreakpoint(point: Omit<JavaRunView['methodBreakpoints'][number], 'id'>) {
      const view = getView()
      if (view.methodBreakpoints.length >= 64) {
        toast.error('最多设置 64 个方法断点')
        return
      }
      const next = [...view.methodBreakpoints, { ...point, id: createNonSecureContextUuid() }]
      set({ methodBreakpoints: next })
      saveMethodBreakpoints(key, next)
      pushConfig()
    },
    removeMethodBreakpoint(id: string) {
      const next = getView().methodBreakpoints.filter((point) => point.id !== id)
      set({ methodBreakpoints: next })
      saveMethodBreakpoints(key, next)
      pushConfig()
    },
    markObject(sessionId: string, objectId: string, label: string) {
      const trimmed = label.trim().slice(0, 64)
      if (!sessionId || !objectId || !trimmed) {
        return
      }
      set({
        objectMarks: {
          ...getView().objectMarks,
          [objectMarkKey(sessionId, objectId)]: trimmed
        }
      })
    },
    unmarkObject(sessionId: string, objectId: string) {
      const view = getView()
      const key = objectMarkKey(sessionId, objectId)
      if (!Object.hasOwn(view.objectMarks, key)) {
        return
      }
      const next = { ...view.objectMarks }
      delete next[key]
      set({ objectMarks: next })
    },
    togglePinnedField(ownerType: string, fieldName: string) {
      if (!ownerType || !fieldName) {
        return
      }
      const view = getView()
      const fieldKey = pinnedFieldKey(ownerType, fieldName)
      const next = view.pinnedFields.includes(fieldKey)
        ? view.pinnedFields.filter((item) => item !== fieldKey)
        : [...view.pinnedFields, fieldKey]
      if (next.length > 256) {
        toast.error('最多固定 256 个字段')
        return
      }
      set({ pinnedFields: next })
      savePinnedFields(key, next)
    }
  }
}

export function createJavaDebugQueries(context: {
  scope: DebugScope
  api: JavaRunApi | undefined
  getView: () => JavaRunView
}) {
  const { scope, api, getView } = context

  async function query(args: DebugQueryArgs): Promise<JavaVariablePage> {
    const session = getView().session
    if (!api || session?.status !== 'paused' || !session.pauseId) {
      throw new Error('请先暂停调试')
    }
    const result = await api
      .debugQuery({
        ...scope,
        id: session.id,
        pauseId: session.pauseId,
        ...args
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : String(e)
        throw new Error(
          message.replace(/^Error invoking remote method 'javaTools:debugQuery': (Error: )?/, ''),
          { cause: e }
        )
      })
    const latest = getView().session
    if (
      latest?.id !== session.id ||
      latest.status !== 'paused' ||
      latest.pauseId !== session.pauseId
    ) {
      throw new Error('栈帧已切换')
    }
    return result
  }

  return {
    async expand(ref: number, offset = 0): Promise<JavaVariablePage> {
      return query({ action: 'expand', ref, offset })
    },
    async evaluate(expression: string) {
      const result = await query({ action: 'evaluate', expression })
      if (!result.variables.length) {
        throw new Error('没有求值结果')
      }
      return result.variables[0]
    },
    async modify(input: JavaDebugModifyInput): Promise<JavaDebugModifyResult> {
      const view = getView()
      const session = view.session
      if (!api?.debugModify) {
        throw new Error('请先暂停调试')
      }
      if (
        !session ||
        session.id !== input.sessionId ||
        session.status !== 'paused' ||
        session.pauseId !== input.pauseId
      ) {
        throw new Error('栈帧已切换或已继续执行，请重新暂停后操作')
      }
      const result = await api
        .debugModify({
          ...scope,
          id: input.sessionId,
          pauseId: input.pauseId,
          target: input.target,
          value: input.value
        })
        .catch((e: unknown) => {
          const message = e instanceof Error ? e.message : String(e)
          throw new Error(
            message.replace(
              /^Error invoking remote method 'javaTools:debugModify': (Error: )?/,
              ''
            ),
            { cause: e }
          )
        })
      if (getView().session?.id !== input.sessionId) {
        throw new Error('栈帧已切换')
      }
      return result
    },
    async reload(): Promise<void> {
      const view = getView()
      if (!api || !view.session?.debug) {
        throw new Error('请先启动调试')
      }
      await api.control({ ...scope, id: view.session.id, action: 'reload' })
    },
    async control(action: JavaControl['action'], frame?: number): Promise<void> {
      const session = getView().session
      if (api && session) {
        await api.control({ ...scope, id: session.id, action, frame })
      }
    }
  }
}

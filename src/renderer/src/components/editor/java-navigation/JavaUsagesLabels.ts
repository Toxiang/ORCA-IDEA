import type { JavaUsageKind, JavaUsagesScope } from './JavaUsagesModel'

export const JAVA_USAGES_SCOPE_LABELS: Record<JavaUsagesScope, { key: string; fallback: string }> =
  {
    all: { key: 'components.javaNavigation.usagesPopup.scope.all', fallback: '全部' },
    current: { key: 'components.javaNavigation.usagesPopup.scope.current', fallback: '当前文件' },
    production: {
      key: 'components.javaNavigation.usagesPopup.scope.production',
      fallback: '项目生产'
    },
    test: { key: 'components.javaNavigation.usagesPopup.scope.test', fallback: '测试' }
  }

export const JAVA_USAGES_KIND_LABELS: Record<JavaUsageKind, { key: string; fallback: string }> = {
  class: { key: 'components.javaNavigation.usagesPopup.memberKind.class', fallback: '类' },
  interface: {
    key: 'components.javaNavigation.usagesPopup.memberKind.interface',
    fallback: '接口'
  },
  enum: { key: 'components.javaNavigation.usagesPopup.memberKind.enum', fallback: '枚举' },
  record: { key: 'components.javaNavigation.usagesPopup.memberKind.record', fallback: '记录' },
  method: { key: 'components.javaNavigation.usagesPopup.memberKind.method', fallback: '方法' },
  field: { key: 'components.javaNavigation.usagesPopup.memberKind.field', fallback: '字段' },
  constant: {
    key: 'components.javaNavigation.usagesPopup.memberKind.constant',
    fallback: '常量字段'
  },
  constructor: {
    key: 'components.javaNavigation.usagesPopup.memberKind.constructor',
    fallback: '构造方法'
  }
}

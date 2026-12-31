import type {
  JavaCallHierarchyExpandRequest,
  JavaCallHierarchyExpandResult,
  JavaCallHierarchyPrepareRequest,
  JavaCallHierarchyPrepareResult,
  JavaNavigationAuthorizationRequest,
  JavaNavigationCancelRequest,
  JavaNavigationQueryRequest,
  JavaNavigationQueryResult,
  JavaNavigationSessionArgs,
  JavaNavigationStatus
} from '../../../shared/java-navigation/java-navigation-contract'

import type { JavaToolsApi } from '../../../shared/java-navigation/java-tools'
export type JavaNavigationApi = JavaToolsApi & {
  ensure: (args: JavaNavigationSessionArgs) => Promise<JavaNavigationStatus>
  status: (args: JavaNavigationSessionArgs) => Promise<JavaNavigationStatus>
  query: (args: JavaNavigationQueryRequest) => Promise<JavaNavigationQueryResult>
  cancel: (args: JavaNavigationCancelRequest) => Promise<void>
  stop: (args: JavaNavigationSessionArgs) => Promise<JavaNavigationStatus>
  setAuthorization: (args: JavaNavigationAuthorizationRequest) => Promise<JavaNavigationStatus>
  prepareCallHierarchy: (
    args: JavaCallHierarchyPrepareRequest
  ) => Promise<JavaCallHierarchyPrepareResult>
  expandCallHierarchy: (
    args: JavaCallHierarchyExpandRequest
  ) => Promise<JavaCallHierarchyExpandResult>
}

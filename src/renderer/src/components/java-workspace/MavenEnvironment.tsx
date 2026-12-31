import { useTranslate } from '@/i18n/use-translate'
import type { JavaWorkspaceView } from '@/lib/java-workspace/use-java-workspace'
import { MavenTreeBranch } from './MavenModuleTree'
export function MavenEnvironment({
  java,
  defaultOpen
}: {
  java: JavaWorkspaceView
  defaultOpen?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const notDetected = t('javaWorkspace.maven.notDetected', 'Not detected')
  const { model } = java
  return (
    <MavenTreeBranch
      title={t('javaWorkspace.maven.environment', 'Environment')}
      defaultOpen={defaultOpen ?? !java.authorized}
    >
      <dl className="grid gap-2 px-2 pb-2 text-xs">
        <div>
          <dt className="text-muted-foreground">
            {t('javaWorkspace.maven.projectRoot', 'Workspace root')}
          </dt>
          <dd className="break-all font-mono">{java.projectRoot}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">JDK {model?.javaVersion}</dt>
          <dd className="break-all font-mono">{model?.javaHome || notDetected}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Maven {model?.toolchain?.mavenVersion}</dt>
          <dd className="break-all font-mono">{model?.mavenPath || notDetected}</dd>
        </div>
      </dl>
      {model && model.warnings.length > 0 && (
        <ul className="space-y-1 px-2 pb-2 text-xs text-muted-foreground">
          {Array.from(new Set(model.warnings)).map((warning) => (
            <li key={warning} className="break-words">
              {warning}
            </li>
          ))}
        </ul>
      )}
    </MavenTreeBranch>
  )
}

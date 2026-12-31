import { applyExclusion } from '@/lib/java-workspace/maven-exclusion'
import { useState, useMemo } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaWorkspaceView, MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { dependencyPaths, exclusionXml } from '@/lib/java-workspace/maven-dependencies'
import { MavenTreeBranch } from './MavenModuleTree'
import { SpringEndpoints } from './SpringEndpoints'
import { resolveRuntimePath } from '../../../../shared/file-access/cross-platform-path'
import { openMavenProblem } from './maven-problem-location'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const dependency = 'org.apache.maven.plugins:maven-dependency-plugin:3.8.1:tree'
const help = 'org.apache.maven.plugins:maven-help-plugin:3.5.1:'
export function MavenAnalysis({
  java,
  modules,
  onRun,
  canRun,
  includeSpring = true
}: {
  java: JavaWorkspaceView
  modules: MavenModule[]
  canRun: boolean
  onRun: (goals: string, pom: string, alsoMake: boolean) => void
  includeSpring?: boolean
}) {
  const t = useTranslate()
  const host = useAppStoreKey('activeWorkspaceExecutionHostId')
  const [selected, select] = useState('')
  const [query, filter] = useState('')
  const [plugin, setPlugin] = useState('')
  const [goal, setGoal] = useState('')
  const [exclusion, setExclusion] = useState('')
  const [direct, setDirect] = useState('')
  const [modulePom, setModulePom] = useState('')
  const current = modules.find((m) => m.pom === selected) ?? modules[0]
  const output = java.build?.status === 'success' ? java.build.output : ''
  const paths = useMemo(() => dependencyPaths(output), [output])
  if (!current) {
    return null
  }
  const pom = current.pom
  const analyze = (task: string) => {
    setExclusion('')
    setModulePom(pom)
    onRun(task, pom, task.startsWith(dependency))
  }
  const descriptions = [...output.matchAll(/^\s*([\w-]+:[\w-]+)\s*$/gm)].map((m) => m[1])
  const conflicts = paths.filter((p) => p.conflict)
  const results = [...conflicts, ...paths.filter((p) => !p.conflict)].filter((p) =>
    p.chain.join(' ').includes(query)
  )
  return (
    <>
      {includeSpring && <SpringEndpoints java={java} modules={modules} />}
      <MavenTreeBranch
        title={t('javaRun.tools.analysis', 'Dependency and plugin tools')}
        defaultOpen={false}
      >
        <div className="grid min-w-0 gap-2 px-1 pb-2 text-xs">
          <Select
            value={pom}
            onValueChange={(v) => {
              select(v)
              setExclusion('')
            }}
          >
            <SelectTrigger
              className="w-full"
              aria-label={t('javaRun.tools.analyzeModule', 'Analyze module')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modules.map((m) => (
                <SelectItem key={m.pom} value={m.pom}>
                  {m.pom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-1">
            <Button
              size="xs"
              variant="outline"
              disabled={!canRun}
              onClick={() => analyze(`${dependency} -Dverbose`)}
            >
              {t('javaRun.tools.deps', 'Dependency tree')}
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={!canRun}
              onClick={() => analyze(`${help}effective-pom`)}
            >
              {t('javaRun.tools.effective', 'Effective POM')}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                void openMavenProblem(
                  {
                    filePath: resolveRuntimePath(java.projectRoot, pom),
                    line: 1,
                    column: 1,
                    message: ''
                  },
                  java.worktreeId ?? '',
                  host
                ).catch((e) => toast.error(String(e)))
              }
            >
              pom.xml
            </Button>
          </div>
          {modulePom === pom && paths.length > 0 && (
            <>
              <span>
                {t('javaRun.tools.conflicts', 'Last build · conflicts')} {conflicts.length} /{' '}
                {paths.length}
              </span>
              <Input
                className="h-7 text-xs"
                value={query}
                onChange={(e) => filter(e.target.value)}
                placeholder="groupId:artifactId"
              />
              <div className="max-h-60 space-y-2 overflow-auto">
                {results.slice(0, 200).map(({ chain, conflict }, i) => (
                  <div className="break-all border-l border-border pl-2 font-mono" key={i}>
                    {chain.join(' → ')}
                    {conflict && <strong className="text-destructive"> → {conflict}</strong>}
                    {chain.length > 1 && (
                      <Button
                        size="xs"
                        variant="link"
                        onClick={() => {
                          setDirect(chain[0])
                          setExclusion(exclusionXml(chain.at(-1)!))
                        }}
                      >
                        {t('javaRun.tools.exclude', 'Exclusion XML')}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {exclusion && (
                <>
                  <p className="break-all">{direct}</p>
                  <pre className="overflow-auto bg-muted p-1">{exclusion}</pre>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      try {
                        applyExclusion(
                          java.worktreeId ?? '',
                          java.projectRoot,
                          resolveRuntimePath(java.projectRoot, pom),
                          direct,
                          exclusion
                        )
                        setExclusion('')
                      } catch (e) {
                        toast.error(String(e))
                      }
                    }}
                  >
                    {t('javaRun.tools.addExclusion', 'Add to open POM')}
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(exclusion)
                        .catch((e) => toast.error(String(e)))
                    }
                  >
                    {t('javaRun.tools.copyXml', 'Copy exclusion for direct dependency')}
                  </Button>
                </>
              )}
            </>
          )}
          <Input
            value={plugin}
            onChange={(e) => setPlugin(e.target.value)}
            className="h-7 text-xs"
            placeholder="compiler / spring-boot"
          />
          <Button
            size="xs"
            variant="outline"
            disabled={!canRun || !/^\w[\w.:-]*$/.test(plugin)}
            onClick={() => analyze(`${help}describe -Dplugin=${plugin} -Ddetail`)}
          >
            {t('javaRun.tools.pluginGoals', 'List plugin goals')}
          </Button>
          {descriptions.map((name, i) => (
            <Button key={i} size="xs" variant="ghost" onClick={() => setGoal(name)}>
              {name}
            </Button>
          ))}
          <Input
            className="h-7 text-xs"
            value={goal}
            placeholder="compiler:compile"
            onChange={(e) => setGoal(e.target.value)}
          />
          <Button
            variant="outline"
            size="xs"
            disabled={!canRun || !/^\w[\w.:-]*:[\w-]+$/.test(goal)}
            onClick={() => onRun(goal, pom, false)}
          >
            {t('javaRun.tools.executeGoal', 'Run plugin goal')}
          </Button>
        </div>
      </MavenTreeBranch>
    </>
  )
}

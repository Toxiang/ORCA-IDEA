import { useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaWorkspaceView, MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { MavenAnalysis } from './MavenAnalysis'
import { MavenEnvironment } from './MavenEnvironment'

const DEFAULT_POM = 'workspace-default'

export function MavenEnvironmentDialog({
  java,
  onClose
}: {
  java: JavaWorkspaceView
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="form" scrollable>
        <DialogHeader>
          <DialogTitle>{t('javaWorkspace.maven.environment', 'Environment')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaWorkspace.maven.environmentDescription',
              'Project JDK, Maven discovery and warnings.'
            )}
          </DialogDescription>
        </DialogHeader>
        <MavenEnvironment java={java} defaultOpen />
      </DialogContent>
    </Dialog>
  )
}

export function MavenGoalsDialog({
  modules,
  canRun,
  onRun,
  onClose
}: {
  modules: MavenModule[]
  canRun: boolean
  onRun: (goals: string, pom?: string, alsoMake?: boolean) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [goals, setGoals] = useState('')
  const [targetPom, setTargetPom] = useState<string>()
  const [alsoMake, setAlsoMake] = useState(false)
  const pom = modules.find((module) => module.pom === targetPom)?.pom
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="form">
        <DialogHeader>
          <DialogTitle>{t('javaWorkspace.maven.customGoals', 'Maven goals')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaWorkspace.maven.customGoalsDescription',
              'Run Maven goals in a module or the workspace POM.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3 text-xs"
          onSubmit={(event) => {
            event.preventDefault()
            onRun(goals, pom, Boolean(pom && alsoMake))
            onClose()
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="maven-goals-target" className="text-xs">
              {t('javaWorkspace.maven.target', 'Maven goal target')}
            </Label>
            <Select value={pom ?? DEFAULT_POM} onValueChange={(value) => setTargetPom(value)}>
              <SelectTrigger
                id="maven-goals-target"
                size="xs"
                className="w-full min-w-0"
                aria-label={t('javaWorkspace.maven.target', 'Maven goal target')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={DEFAULT_POM}>
                  {t('javaWorkspace.maven.defaultPom', 'Workspace POM')}
                </SelectItem>
                {modules.map((module) => (
                  <SelectItem key={module.pom} value={module.pom} title={module.pom}>
                    {module.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {pom && (
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                size="sm"
                checked={alsoMake}
                onCheckedChange={(checked) => setAlsoMake(checked === true)}
              />
              {t('javaWorkspace.maven.includeDependencies', 'Include required modules')}
            </label>
          )}
          <div className="grid gap-1">
            <Label htmlFor="maven-goals-input" className="text-xs">
              {t('javaWorkspace.maven.customGoals', 'Maven goals')}
            </Label>
            <Input
              id="maven-goals-input"
              value={goals}
              placeholder="clean package"
              className="h-7 font-mono text-xs"
              onChange={(event) => setGoals(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('javaWorkspace.action.cancel', 'Cancel')}
            </Button>
            <Button size="sm" variant="secondary" type="submit" disabled={!canRun || !goals.trim()}>
              <Play aria-hidden />
              {t('javaWorkspace.maven.runGoals', 'Run goals')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function MavenAnalysisDialog({
  java,
  modules,
  canRun,
  onRun,
  onClose
}: {
  java: JavaWorkspaceView
  modules: MavenModule[]
  canRun: boolean
  onRun: (goals: string, pom: string, alsoMake: boolean) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('javaRun.tools.analysis', 'Dependency and plugin tools')}</DialogTitle>
          <DialogDescription>
            {t(
              'javaWorkspace.maven.analysisDescription',
              'Analyze the dependency tree, effective POM, and plugin goals.'
            )}
          </DialogDescription>
        </DialogHeader>
        <MavenAnalysis
          java={java}
          modules={modules}
          canRun={canRun}
          onRun={onRun}
          includeSpring={false}
        />
      </DialogContent>
    </Dialog>
  )
}

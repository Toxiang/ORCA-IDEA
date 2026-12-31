import { JavaLaunchOptions } from './JavaLaunchOptions'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaRunConfig } from '../../../../shared/java-navigation/java-run'
import type { MavenModule } from '@/lib/java-workspace/use-java-workspace'
import { mainClassOf, type JavaMainTarget } from '@/lib/java-workspace/java-main-targets'

const AUTO_MODULE = 'workspace-auto'
const NO_TARGETS: JavaMainTarget[] = []

export function JavaRunSettingsDialog({
  config,
  name,
  names,
  remove,
  onSave,
  onClose,
  modules,
  targets = NO_TARGETS
}: {
  config: JavaRunConfig
  name: string
  names: string[]
  remove?: () => void
  onSave: (name: string, patch: JavaRunConfig) => void
  onClose: () => void
  modules?: MavenModule[]
  targets?: JavaMainTarget[]
}): React.JSX.Element {
  const t = useTranslate()
  const [draft, setDraft] = useState(config)
  const [label, setLabel] = useState(name)
  const [deleting, setDeleting] = useState(false)
  const conflict = names.includes(label.trim())
  const candidates = targets.filter((target) => !draft.pom || target.pom === draft.pom)
  const detectedLabel = t('javaRun.launch.discovered', 'Detected main classes')
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="scrollbar-sleek max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('javaRun.tools.settings', 'Run configuration')}</DialogTitle>
          <DialogDescription>
            {t('javaRun.tools.local', 'Saved in this workspace. Changes apply on the next launch.')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!label.trim() || conflict) {
              return
            }
            onSave(label.trim(), { ...draft, profiles: draft.profiles.trim() })
            onClose()
          }}
        >
          <label className="grid gap-1.5 text-xs font-medium">
            {t('javaRun.tools.name', 'Configuration name')}
            <Input
              value={label}
              maxLength={80}
              required
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Orders API"
            />
            {conflict && (
              <span className="text-destructive">
                {t('javaRun.tools.duplicate', 'Name already exists')}
              </span>
            )}
          </label>
          <Select
            value={draft.kind ?? 'boot'}
            onValueChange={(v) => setDraft({ ...draft, kind: v as JavaRunConfig['kind'] })}
          >
            <SelectTrigger
              aria-label={t('javaRun.tools.kind', 'Configuration type')}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="boot">Spring Boot</SelectItem>
              <SelectItem value="main">Java Main</SelectItem>
              <SelectItem value="junit">JUnit</SelectItem>
              <SelectItem value="attach">Remote JVM · JDWP</SelectItem>
            </SelectContent>
          </Select>
          {modules && modules.length > 0 && draft.kind !== 'attach' && (
            <label className="grid gap-1.5 text-xs font-medium">
              {t('javaRun.launch.module', 'Launch module')}
              <Select
                value={draft.pom || AUTO_MODULE}
                onValueChange={(value) => {
                  const pom = value === AUTO_MODULE ? '' : value
                  const reset = pom && pom !== draft.pom
                  setDraft({
                    ...draft,
                    pom,
                    ...(reset && { mainClass: undefined, bootMainClass: undefined })
                  })
                }}
              >
                <SelectTrigger
                  size="xs"
                  className="w-full min-w-0"
                  aria-label={t('javaRun.launch.module', 'Launch module')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO_MODULE}>
                    {t('javaRun.launch.autoModule', 'Auto-select module')}
                  </SelectItem>
                  {modules
                    .filter((module) => module.packaging !== 'pom')
                    .map((module) => (
                      <SelectItem key={module.pom} value={module.pom} title={module.pom}>
                        {module.name}
                      </SelectItem>
                    ))}
                  {draft.pom && !modules.some((module) => module.pom === draft.pom) && (
                    <SelectItem value={draft.pom} disabled>
                      {draft.pom}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </label>
          )}
          {draft.kind !== 'attach' && draft.kind !== 'junit' && candidates.length > 0 && (
            <Select
              value={candidates.find((entry) => entry.mainClass === mainClassOf(draft))?.key ?? ''}
              onValueChange={(key) => {
                const target = candidates.find((entry) => entry.key === key)
                if (!target) {
                  return
                }
                setDraft({
                  ...draft,
                  pom: target.pom,
                  kind: target.springBoot ? 'boot' : 'main',
                  mainClass: target.springBoot ? undefined : target.mainClass,
                  bootMainClass: target.springBoot ? target.mainClass : undefined
                })
              }}
            >
              <SelectTrigger aria-label={detectedLabel} className="w-full min-w-0">
                <SelectValue placeholder={detectedLabel} />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((target) => (
                  <SelectItem key={target.key} value={target.key} description={target.relativePath}>
                    {target.mainClass}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <JavaLaunchOptions draft={draft} setDraft={setDraft} />
          {draft.kind === 'attach' ? (
            <>
              <label className="grid gap-1 text-xs">
                {t('javaRun.tools.host', 'Host')}
                <Input
                  value={draft.host ?? ''}
                  required
                  placeholder="localhost"
                  onChange={(e) => setDraft({ ...draft, host: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs">
                {t('javaRun.tools.port', 'Port')}
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  required
                  value={draft.port || ''}
                  placeholder="5005"
                  onChange={(e) => setDraft({ ...draft, port: Number(e.target.value) })}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                {t(
                  'javaRun.tools.trusted',
                  'Use a trusted host or a local tunnel. Disconnect leaves the JVM running.'
                )}
              </p>
            </>
          ) : draft.kind === 'junit' ? (
            <>
              <label className="grid gap-1 text-xs">
                {t('javaRun.tools.selector', 'Test class or Class#method')}
                <Input
                  value={draft.test ?? ''}
                  required
                  placeholder="example.PricingTest#total"
                  onChange={(e) => setDraft({ ...draft, test: e.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={!!draft.coverage}
                  onCheckedChange={(checked) => setDraft({ ...draft, coverage: checked === true })}
                />
                {t('javaRun.coverage.enable', 'Collect coverage (JaCoCo)')}
              </label>
              <p className="text-xs text-muted-foreground">
                {t(
                  'javaRun.coverage.enableHint',
                  'Runs JUnit with JaCoCo and writes an XML report under target/site/jacoco.'
                )}
              </p>
            </>
          ) : (
            <>
              {draft.kind !== 'main' && (
                <label className="grid gap-1.5 text-xs font-medium">
                  {t('javaRun.settings.profiles', 'Spring profiles')}
                  <Input
                    value={draft.profiles}
                    placeholder="dev,local"
                    className="h-8 font-mono text-xs"
                    onChange={(event) => setDraft({ ...draft, profiles: event.target.value })}
                  />
                </label>
              )}
              <label className="grid gap-1.5 text-xs font-medium">
                {t('javaRun.settings.args', 'Application arguments')}
                <Textarea
                  variant="code"
                  rows={2}
                  spellCheck={false}
                  value={draft.args}
                  placeholder='--app.name="Local service"'
                  onChange={(event) => setDraft({ ...draft, args: event.target.value })}
                />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">
                {t('javaRun.settings.vmArgs', 'VM arguments')}
                <Textarea
                  variant="code"
                  rows={2}
                  spellCheck={false}
                  value={draft.vmArgs}
                  placeholder="-Xmx512m"
                  onChange={(event) => setDraft({ ...draft, vmArgs: event.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={!!draft.rememberArgs}
                  onCheckedChange={(checked) =>
                    setDraft({ ...draft, rememberArgs: checked === true })
                  }
                />
                {t(
                  'javaRun.tools.rememberEnv',
                  'Remember arguments and environment variables locally in plain text. Avoid secrets.'
                )}
              </label>
              <Select
                value={draft.reloadMode ?? 'manual'}
                onValueChange={(v) =>
                  setDraft({ ...draft, reloadMode: v as JavaRunConfig['reloadMode'] })
                }
              >
                <SelectTrigger
                  aria-label={t('javaRun.tools.reloadMode', 'Hot swap policy')}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">
                    {t('javaRun.tools.manual', 'Hot swap manually')}
                  </SelectItem>
                  <SelectItem value="ask">{t('javaRun.tools.ask', 'Ask on save')}</SelectItem>
                  <SelectItem value="auto">
                    {t('javaRun.tools.auto', 'Hot swap after save or build')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
          <DialogFooter>
            {remove && (
              <Button
                className="mr-auto"
                variant="ghost"
                type="button"
                onClick={() => {
                  if (!deleting) {
                    setDeleting(true)
                    return
                  }
                  remove()
                  onClose()
                }}
              >
                {deleting
                  ? t('javaRun.tools.confirmRemove', 'Confirm removal')
                  : t('javaRun.tools.remove', 'Delete configuration')}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              {t('javaWorkspace.action.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={!label.trim() || conflict}>
              {t('javaWorkspace.action.save', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

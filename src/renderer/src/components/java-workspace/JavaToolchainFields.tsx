import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import type { JavaWorkspaceConfig } from '@/lib/java-workspace/use-java-workspace'
import type { MavenInspection } from '../../../../shared/java-navigation/java-tools'

type Props = {
  draft: JavaWorkspaceConfig
  model?: MavenInspection
  patch: (changes: Partial<JavaWorkspaceConfig>) => void
}
function PathField({
  id,
  title,
  value,
  onChange,
  file = false,
  override
}: {
  id: string
  title: string
  value: string
  onChange: (value: string) => void
  file?: boolean
  override?: { checked: boolean; toggle: (enabled: boolean) => void }
}) {
  const t = useTranslate()
  const disabled = override && !override.checked
  const [editing, setEditing] = useState<string>()
  async function pick() {
    try {
      const selected = file
        ? await window.api.shell.pickAttachment()
        : await window.api.shell.pickDirectory({ defaultPath: value || undefined })
      if (selected) {
        onChange(selected)
      }
    } catch (error) {
      toast.error(String(error))
    }
  }
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-xs">
          {title}
        </Label>
        {override && (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Checkbox
              size="sm"
              checked={override.checked}
              onCheckedChange={(v) => override.toggle(v === true)}
            />
            {t('javaWorkspace.sdk.override', 'Override')}
          </label>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-1">
        <Input
          id={id}
          value={editing ?? value}
          onBlur={() => setEditing(undefined)}
          title={value}
          readOnly={disabled}
          className="h-8 min-w-0 font-mono text-xs read-only:bg-muted/40 read-only:text-muted-foreground"
          onChange={(e) => {
            setEditing(e.target.value)
            onChange(e.target.value)
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={disabled}
          aria-label={t('javaWorkspace.sdk.browse', 'Browse for {{name}}', { name: title })}
          onClick={() => void pick()}
        >
          <FolderOpen aria-hidden />
        </Button>
      </div>
    </div>
  )
}

export function JdkFields({ draft, model, patch }: Props) {
  const t = useTranslate()
  const jdks = model?.toolchain?.jdks ?? []
  const auto = t('javaWorkspace.settings.auto', 'Detect automatically')
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="project-sdk" className="text-xs">
          {t('javaWorkspace.sdk.project', 'Project JDK')}
        </Label>
        <Select
          value={
            draft.javaHome
              ? jdks.some((jdk) => jdk.home === draft.javaHome)
                ? draft.javaHome
                : 'custom'
              : 'auto'
          }
          onValueChange={(value) => patch({ javaHome: value === 'auto' ? '' : value })}
        >
          <SelectTrigger id="project-sdk" className="w-full min-w-0" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" className="max-w-[min(75vw,36rem)]">
            <SelectItem value="auto">
              {auto}
              {!draft.javaHome && model?.javaVersion && ` · JDK ${model.javaVersion}`}
            </SelectItem>
            {jdks.map(({ home, version }) => (
              <SelectItem key={home} value={home} title={home}>
                <span className="truncate">
                  JDK {version} · {home}
                </span>
              </SelectItem>
            ))}
            {draft.javaHome && !jdks.some((jdk) => jdk.home === draft.javaHome) && (
              <SelectItem value="custom" disabled>
                {t('javaWorkspace.settings.custom', 'Custom installation')}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <PathField
        id="project-java-home"
        title={t('javaWorkspace.settings.jdk', 'Project JDK home')}
        value={draft.javaHome || model?.javaHome || ''}
        onChange={(javaHome) => patch({ javaHome })}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t(
          'javaWorkspace.sdk.usage',
          'Maven and the Java editor use this JDK. Run configurations can select a different JDK.'
        )}
      </p>
      <div className="grid min-w-0 gap-2 border-t pt-4">
        <h3 className="text-xs font-medium">
          {t('javaWorkspace.sdk.installed', 'Available JDKs')}
        </h3>
        {jdks.map(({ home, version }) => (
          <button
            key={home}
            type="button"
            onClick={() => patch({ javaHome: home })}
            aria-pressed={draft.javaHome === home}
            className="flex min-w-0 items-baseline gap-3 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent aria-pressed:bg-muted"
          >
            <span className="shrink-0 font-medium">JDK {version}</span>
            <span className="break-all font-mono text-muted-foreground">{home}</span>
          </button>
        ))}
        {model && !jdks.length && (
          <p className="text-xs text-muted-foreground">
            {t('javaWorkspace.maven.notDetected', 'Not detected')}
          </p>
        )}
      </div>
    </div>
  )
}

type Overrides = { settingsFile: boolean; localRepository: boolean }
export function MavenFields({
  draft,
  model,
  patch,
  overrides,
  setOverrides
}: Props & { overrides: Overrides; setOverrides: (next: Overrides) => void }) {
  const t = useTranslate()
  const tools = model?.toolchain
  const options = [
    ['offline', t('javaWorkspace.settings.offline', 'Work offline')],
    ['skipTests', t('javaWorkspace.settings.skipTests', 'Skip tests')],
    ['updateSnapshots', t('javaWorkspace.settings.updateSnapshots', 'Update snapshots')]
  ] as const
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="project-maven-source" className="text-xs">
          {t('javaWorkspace.settings.mavenSource', 'Maven source')}
        </Label>
        <Select
          value={draft.mavenSource}
          onValueChange={(value) => {
            if (
              value === 'auto' ||
              value === 'custom' ||
              value === 'system' ||
              value === 'wrapper'
            ) {
              patch({ mavenSource: value })
            }
          }}
        >
          <SelectTrigger id="project-maven-source" size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">
              {t('javaWorkspace.settings.auto', 'Detect automatically')}
            </SelectItem>
            <SelectItem value="wrapper">
              {t('javaWorkspace.settings.wrapper', 'Project Maven Wrapper')}
            </SelectItem>
            <SelectItem value="system">
              {t('javaWorkspace.settings.system', 'System Maven')}
            </SelectItem>
            <SelectItem value="custom">
              {t('javaWorkspace.settings.custom', 'Custom installation')}
            </SelectItem>
          </SelectContent>
        </Select>
        {draft.mavenSource !== 'custom' && (
          <p className="break-all font-mono text-xs text-muted-foreground">
            {tools?.wrapper ? model?.mavenPath : tools?.mavenHome}
          </p>
        )}
      </div>
      {draft.mavenSource === 'custom' && (
        <PathField
          id="project-maven-home"
          title={t('javaWorkspace.settings.mavenHome', 'Custom Maven home')}
          value={draft.mavenHome}
          onChange={(mavenHome) => patch({ mavenHome })}
        />
      )}
      <PathField
        id="project-maven-settings"
        title={t('javaWorkspace.settings.settingsFile', 'User settings.xml path')}
        file
        value={overrides.settingsFile ? draft.settingsFile : tools?.settingsFile || ''}
        onChange={(settingsFile) => patch({ settingsFile })}
        override={{
          checked: overrides.settingsFile,
          toggle: (on) => {
            setOverrides({ ...overrides, settingsFile: on })
            patch({ settingsFile: on ? tools?.settingsFile || '' : '' })
          }
        }}
      />
      {!draft.settingsFile && tools && !tools.settingsExists && (
        <p className="-mt-2 text-xs text-muted-foreground">
          {t(
            'javaWorkspace.sdk.defaultSettings',
            'No user settings file. Maven uses its installation defaults.'
          )}
        </p>
      )}
      <PathField
        id="project-maven-local"
        title={t('javaWorkspace.settings.localRepository', 'Local repository path')}
        value={overrides.localRepository ? draft.localRepository : tools?.localRepository || ''}
        onChange={(localRepository) => patch({ localRepository })}
        override={{
          checked: overrides.localRepository,
          toggle: (on) => {
            setOverrides({ ...overrides, localRepository: on })
            patch({ localRepository: on ? tools?.localRepository || '' : '' })
          }
        }}
      />
      <div className="grid gap-1.5">
        <Label className="text-xs" htmlFor="project-maven-pom">
          {t('javaWorkspace.settings.pom', 'POM path relative to the workspace')}
        </Label>
        <Input
          id="project-maven-pom"
          className="h-8 font-mono text-xs"
          value={draft.pom}
          placeholder={tools?.pom || t('javaWorkspace.settings.auto', 'Detect automatically')}
          onChange={(event) => patch({ pom: event.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-4 border-t pt-4">
        {options.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={draft[key]}
              onCheckedChange={(checked) => patch({ [key]: checked === true })}
            />
            {label}
          </label>
        ))}
      </div>
    </div>
  )
}

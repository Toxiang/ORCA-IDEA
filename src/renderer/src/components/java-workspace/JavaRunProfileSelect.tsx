import { JavaSessionStatusIcon } from './JavaSessionStatusIcon'
import { Plus, Settings2 } from 'lucide-react'
import {
  JavaApplication,
  SpringApplication,
  JUnitConfiguration,
  RemoteJvm
} from '@/assets/idea-actions/java'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { isDefaultRunProfile } from '@/lib/java-workspace/java-run-profiles'
import {
  mainClassOf,
  targetProfile,
  type JavaMainTarget
} from '@/lib/java-workspace/java-main-targets'
import type { JavaRunConfig, JavaRunView } from '../../../../shared/java-navigation/java-run'
import { isJavaRunActive } from './java-run-status'

const profileIcons = {
  boot: SpringApplication,
  main: JavaApplication,
  attach: RemoteJvm,
  junit: JUnitConfiguration
}

function ProfileIcon({ kind }: { kind?: JavaRunConfig['kind'] }) {
  const Icon = kind ? profileIcons[kind] : Settings2
  return <Icon className="size-4 shrink-0" aria-hidden />
}

export function JavaRunProfileSelect({
  run,
  targets,
  selected,
  label,
  choose,
  onCreate
}: {
  run: JavaRunView
  targets: JavaMainTarget[]
  selected?: JavaMainTarget
  label: string
  choose: (target: JavaMainTarget) => void
  onCreate: () => void
}) {
  const t = useTranslate()
  const profiles = run.profiles.filter((p) => !isDefaultRunProfile(p) || run.sessions[p.key])
  const available = targets.filter((target) => !targetProfile(target, profiles))
  const title = [
    selected?.mainClass ?? mainClassOf(run.config),
    selected?.relativePath ?? run.config.pom,
    label
  ]
    .filter(Boolean)
    .join(' · ')
  const full = profiles.filter((p) => !p.temporary).length >= 32
  return (
    <Select
      value={selected?.key ?? run.activeKey}
      onValueChange={(key) => {
        if (key === 'create-profile') {
          onCreate()
          return
        }
        const target = available.find((entry) => entry.key === key)
        if (target) {
          choose(target)
        } else {
          run.select(key)
        }
      }}
    >
      <SelectTrigger
        size="xs"
        aria-label={t('javaRun.tools.profile', 'Select configuration')}
        title={title}
        data-java-run-profile-select=""
        className="h-8 min-w-0 max-w-[18rem] gap-1.5 border-transparent bg-transparent px-2 shadow-none hover:bg-accent focus-visible:ring-1 @max-[42rem]:max-w-[12rem]"
      >
        <ProfileIcon
          kind={
            selected
              ? selected.springBoot
                ? 'boot'
                : 'main'
              : (run.config.kind ?? (run.config.bootMainClass ? 'boot' : undefined))
          }
        />
        <SelectValue>
          <span className="truncate">{label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" position="popper" className="max-w-[min(32rem,90vw)]">
        {profiles.length > 0 && (
          <SelectGroup>
            <SelectLabel>{t('javaRun.tools.settings', 'Run configuration')}</SelectLabel>
            {profiles.map((profile) => {
              const details = [mainClassOf(profile.config), profile.config.pom]
                .filter(Boolean)
                .join(' · ')
              return (
                <SelectItem
                  key={profile.key}
                  value={profile.key}
                  title={details || profile.name}
                  description={details && <span className="block truncate">{details}</span>}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ProfileIcon kind={profile.config.kind ?? 'boot'} />
                    <span className="truncate">
                      {profile.name}{' '}
                      {profile.temporary ? t('javaRun.tools.temporary', 'Temporary') : ''}
                    </span>
                    {isJavaRunActive(run.sessions[profile.key]?.status) && (
                      <JavaSessionStatusIcon status={run.sessions[profile.key].status} />
                    )}
                  </span>
                </SelectItem>
              )
            })}
          </SelectGroup>
        )}
        {available.length > 0 && (
          <SelectGroup>
            <SelectLabel>{t('javaRun.launch.discovered', 'Detected main classes')}</SelectLabel>
            {available.map((target) => (
              <SelectItem
                key={target.key}
                value={target.key}
                title={target.relativePath}
                disabled={full}
                description={<span className="block truncate">{target.relativePath}</span>}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ProfileIcon kind={target.springBoot ? 'boot' : 'main'} />
                  <span className="truncate">{target.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        )}
        <SelectItem value="create-profile" disabled={full}>
          <Plus aria-hidden />
          {t('javaRun.tools.newRun', 'New configuration')}
        </SelectItem>
      </SelectContent>
    </Select>
  )
}

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaRunConfig } from '../../../../shared/java-navigation/java-run'
export function JavaLaunchOptions({
  draft,
  setDraft
}: {
  draft: JavaRunConfig
  setDraft: (value: JavaRunConfig) => void
}) {
  const t = useTranslate()
  const field = (
    key: 'javaHome' | 'mainClass' | 'bootMainClass' | 'cwd',
    title: string,
    placeholder: string
  ) => (
    <label className="grid gap-1 text-xs font-medium">
      {title}
      <Input
        className="h-8 font-mono text-xs"
        placeholder={placeholder}
        value={draft[key] ?? ''}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
    </label>
  )
  return (
    <>
      {draft.kind === 'main' &&
        field('mainClass', t('javaRun.tools.mainClass', 'Main class'), 'example.Main')}
      {(!draft.kind || draft.kind === 'boot') &&
        field('bootMainClass', t('javaRun.tools.mainClass', 'Main class'), 'example.Application')}
      {field('javaHome', 'JDK', t('javaRun.tools.defaultJdk', 'Use workspace JDK'))}
      {draft.kind !== 'junit' && draft.kind !== 'attach' && (
        <>
          {field(
            'cwd',
            t('javaRun.tools.cwd', 'Working directory'),
            t('javaRun.tools.cwdHint', 'Relative to workspace, defaults to module')
          )}
          <label className="grid gap-1 text-xs font-medium">
            {t('javaRun.tools.env', 'Environment variables')}
            <Textarea
              variant="code"
              rows={2}
              spellCheck={false}
              value={draft.env ?? ''}
              placeholder="KEY=value"
              onChange={(e) => setDraft({ ...draft, env: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium">
            {t('javaRun.tools.before', 'Before launch · Maven')}
            <Select
              value={draft.beforeLaunch || 'none'}
              onValueChange={(value) =>
                setDraft({ ...draft, beforeLaunch: value === 'none' ? '' : value })
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('javaRun.tools.noTask', 'No extra task')}</SelectItem>
                {[
                  'clean',
                  'validate',
                  'generate-sources',
                  'compile',
                  'test',
                  'package',
                  'verify'
                ].map((v) => (
                  <SelectItem value={v} key={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </>
      )}
    </>
  )
}

import { Cat } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { matchesSettingsSearch, normalizeSettingsSearchQuery } from '../../search/settings-search'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  getTerminalAdvancedTypographySearchEntries,
  getTerminalCursorSearchEntries,
  getTerminalTypographySearchEntries
} from './terminal-typography-search'
import { getTerminalConfigImportSearchEntries } from '../configuration/terminal-config-import-search'
import { getTerminalPaneAppearanceSearchEntries } from './terminal-pane-appearance-search'
import { getTerminalWindowSearchEntries } from './terminal-window-search'
import { Button } from '../../../ui/button'
import { SettingsRow } from '../../form-controls/SettingsFormControls'
import { SettingsGroupSubsection } from '../../section-layout/SettingsGroup'
import { FontAutocomplete } from '../../appearance/fonts/FontAutocomplete'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { TerminalFontSizeSetting } from './TerminalFontSizeSetting'
import { TerminalAdvancedTypographyControls } from './TerminalAdvancedTypographyControls'
import type { SettingsHostScope } from '../../host-scope/settings-host-scope'
import { TerminalWindowSection } from './TerminalWindowSection'
import { TerminalCursorAppearanceSection } from './TerminalCursorAppearanceSection'
import { TerminalPaneAppearanceSection } from './TerminalPaneAppearanceSection'
import { SettingsGroupDisclosure } from '../../section-layout/SettingsGroupDisclosure'
import { TerminalConfigImportModal } from '../configuration/TerminalConfigImportModal'
import type { UseTerminalConfigImportReturn } from '../configuration/useTerminalConfigImport'
import type { UseWarpThemeImportReturn } from '../themes/useWarpThemeImport'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import ghosttyIcon from '../../../../../../../resources/ghostty.svg'
import { useTranslate } from '@/i18n/use-translate'

type TerminalAppearanceSectionProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  systemPrefersDark: boolean
  terminalFontSuggestions: string[]
  onRequestFontSuggestions?: () => void
  terminalConfigImport: UseTerminalConfigImportReturn
  warpThemes: UseWarpThemeImportReturn
  forceVisiblePrimary?: boolean
  hostScope?: SettingsHostScope
}

export function TerminalAppearanceSection({
  settings,
  updateSettings,
  terminalFontSuggestions,
  onRequestFontSuggestions,
  terminalConfigImport,
  forceVisiblePrimary = false
}: TerminalAppearanceSectionProps): React.JSX.Element {
  const t = useTranslate()
  const searchQuery = useAppStoreKey('settingsSearchQuery')
  const isSearching = normalizeSettingsSearchQuery(searchQuery).length > 0
  const [, setPreviewFontFamily] = useState<string | null>(null)
  const showDesktopThemeImports = !isWebClientLocation()
  const terminalTypographyEntries = getTerminalTypographySearchEntries()
  const configImportEntries = getTerminalConfigImportSearchEntries()

  // Filter each advanced group independently so search cannot leave empty headers.
  const typographyMatches = matchesSettingsSearch(
    searchQuery,
    getTerminalAdvancedTypographySearchEntries()
  )
  const cursorMatches = matchesSettingsSearch(searchQuery, getTerminalCursorSearchEntries())
  const paneMatches = matchesSettingsSearch(searchQuery, getTerminalPaneAppearanceSearchEntries())
  const windowMatches = matchesSettingsSearch(searchQuery, getTerminalWindowSearchEntries())
  const primaryTypographyMatches = matchesSettingsSearch(
    searchQuery,
    terminalTypographyEntries.slice(0, 2)
  )
  const configImportMatches =
    showDesktopThemeImports && matchesSettingsSearch(searchQuery, configImportEntries)
  const showPrimaryTypography =
    !isSearching ||
    forceVisiblePrimary ||
    primaryTypographyMatches ||
    typographyMatches ||
    configImportMatches
  const showConfigImports =
    showDesktopThemeImports && (!isSearching || forceVisiblePrimary || configImportMatches)
  const showTypographyAdvancedDisclosure = !isSearching || typographyMatches

  const advancedGroups = [
    cursorMatches
      ? {
          key: 'cursor',
          node: (
            <TerminalCursorAppearanceSection settings={settings} updateSettings={updateSettings} />
          )
        }
      : null,
    paneMatches
      ? {
          key: 'pane',
          node: (
            <TerminalPaneAppearanceSection settings={settings} updateSettings={updateSettings} />
          )
        }
      : null,
    windowMatches
      ? {
          key: 'window',
          node: <TerminalWindowSection settings={settings} updateSettings={updateSettings} />
        }
      : null
  ].filter((group): group is { key: string; node: React.JSX.Element } => group !== null)
  const showAdvancedDisclosure = !isSearching || cursorMatches || paneMatches || windowMatches
  const renderAdvancedContent = (): ReactNode =>
    showAdvancedDisclosure ? (
      <SettingsGroupDisclosure>
        {advancedGroups.map((group) => (
          <Fragment key={group.key}>{group.node}</Fragment>
        ))}
      </SettingsGroupDisclosure>
    ) : null

  return (
    <>
      {/* Preview grids stack full-width because this expanded column stays narrower than xl. */}
      {showPrimaryTypography ? (
        <SettingsGroupSubsection
          title={t(
            'auto.components.settings.TerminalAppearanceSection.5ae74b7796',
            'Terminal typography'
          )}
          action={
            showConfigImports ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void terminalConfigImport.handleClick('ghostty')}
                >
                  <img src={ghosttyIcon} alt="" aria-hidden="true" className="size-4" />
                  {t(
                    'auto.components.settings.TerminalAppearanceSection.855a76343a',
                    'Import from Ghostty'
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void terminalConfigImport.handleClick('kitty')}
                >
                  <Cat className="size-4" aria-hidden="true" />
                  {t(
                    'auto.components.settings.TerminalAppearanceSection.kitty_import',
                    'Import from Kitty'
                  )}
                </Button>
              </div>
            ) : null
          }
        >
          <TerminalFontSizeSetting
            settings={settings}
            updateSettings={updateSettings}
            forceVisible={forceVisiblePrimary}
          />

          <SearchableSetting
            title={t(
              'auto.components.settings.TerminalAppearanceSection.a157b95a08',
              'Font family'
            )}
            description={terminalTypographyEntries[1]?.description}
            keywords={terminalTypographyEntries[1]?.keywords}
            forceVisible={forceVisiblePrimary}
          >
            <SettingsRow
              label={t(
                'auto.components.settings.TerminalAppearanceSection.a157b95a08',
                'Font family'
              )}
              control={
                <FontAutocomplete
                  value={settings.terminalFontFamily}
                  suggestions={terminalFontSuggestions}
                  onRequestSuggestions={onRequestFontSuggestions}
                  onChange={(value) => updateSettings({ terminalFontFamily: value })}
                  onPreviewFontFamily={setPreviewFontFamily}
                />
              }
            />
          </SearchableSetting>

          {showTypographyAdvancedDisclosure ? (
            <SettingsGroupDisclosure>
              <TerminalAdvancedTypographyControls
                settings={settings}
                updateSettings={updateSettings}
              />
            </SettingsGroupDisclosure>
          ) : null}
        </SettingsGroupSubsection>
      ) : null}

      {renderAdvancedContent()}

      {showDesktopThemeImports ? (
        <TerminalConfigImportModal
          format={terminalConfigImport.format}
          open={terminalConfigImport.open}
          onOpenChange={terminalConfigImport.handleOpenChange}
          preview={terminalConfigImport.preview}
          loading={terminalConfigImport.loading}
          choosingFile={terminalConfigImport.choosingFile}
          onApply={terminalConfigImport.handleApply}
          onChooseFile={terminalConfigImport.handleChooseFile}
          applied={terminalConfigImport.applied}
          applyError={terminalConfigImport.applyError}
        />
      ) : null}
    </>
  )
}

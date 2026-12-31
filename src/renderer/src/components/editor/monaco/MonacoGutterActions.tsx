import type { editor } from 'monaco-editor'
import { Bookmark, BookmarkMinus, BookmarkPlus, BookMarked, Settings2 } from 'lucide-react'
import { GENERAL_SETTING_ANCHORS } from '@/components/settings/general/general-setting-anchors'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getModelBookmarks } from './monaco-model-bookmarks'

type GutterProps = { editor: editor.IStandaloneCodeEditor; line: number }

function BookmarkActions({ editor, line }: GutterProps): React.JSX.Element | null {
  const t = useTranslate()
  const model = editor.getModel()
  const bookmarks = model && getModelBookmarks(model)
  if (!model || !bookmarks) {
    return null
  }
  const marks = bookmarks.list()
  const current = marks.find((mark) => mark.line === line)
  const occupied = new Set(marks.map((mark) => mark.mnemonic))
  const Icon = current ? BookmarkMinus : Bookmark
  return (
    <>
      <DropdownMenuItem
        data-gutter-action="bookmark"
        onSelect={() => (current ? bookmarks.remove(line) : bookmarks.set(line))}
      >
        <Icon />
        {current
          ? t('editorGutter.removeBookmark', 'Remove Bookmark')
          : t('editorGutter.addBookmark', 'Add Bookmark')}
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger data-gutter-action="mnemonic">
          <BookmarkPlus />
          {current?.mnemonic
            ? t('editorGutter.changeMnemonic', 'Change Mnemonic')
            : t('editorGutter.addMnemonic', 'Add Mnemonic Bookmark')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="grid grid-cols-6 gap-0.5" scrollable>
          {Array.from('1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ', (key) => (
            <DropdownMenuItem
              key={key}
              data-gutter-mnemonic={key}
              data-current={key === current?.mnemonic}
              disabled={occupied.has(key)}
              className="size-7 justify-center p-0 font-mono"
              onSelect={() => bookmarks.set(line, key)}
            >
              {key}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {marks.length > 0 && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-gutter-action="jump">
            <BookMarked />
            {t('editorGutter.jump', 'Go to Bookmark in File')}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent scrollable>
            {marks.map((mark) => (
              <DropdownMenuItem
                key={mark.line}
                data-gutter-jump={mark.line}
                onSelect={() => {
                  editor.setPosition({ lineNumber: mark.line, column: 1 })
                  editor.revealLineInCenterIfOutsideViewport(mark.line)
                }}
              >
                <span className="w-4 text-center font-mono text-primary">
                  {mark.mnemonic ?? <Bookmark />}
                </span>
                <span className="text-muted-foreground tabular-nums">{mark.line}</span>
                <span className="max-w-56 truncate font-mono">
                  {model.getLineContent(mark.line).trim().slice(0, 100)}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      <DropdownMenuSeparator />
    </>
  )
}

function AppearanceMenu({ editor }: Pick<GutterProps, 'editor'>): React.JSX.Element {
  const t = useTranslate()
  const options = editor.getRawOptions()
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger data-gutter-action="appearance" inset>
        {t('editorGutter.appearance', 'Appearance')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent data-gutter-appearance="" scrollable>
        <DropdownMenuCheckboxItem
          checked={options.lineNumbers !== 'off'}
          onCheckedChange={(checked) =>
            editor.updateOptions({ lineNumbers: checked ? 'on' : 'off' })
          }
        >
          {t('editorGutter.lineNumbers', 'Show Line Numbers')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={options.showFoldingControls !== 'never'}
          onCheckedChange={(checked) =>
            editor.updateOptions({ showFoldingControls: checked ? 'mouseover' : 'never' })
          }
        >
          {t('editorGutter.folding', 'Show Folding Controls')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={options.guides?.indentation !== false}
          onCheckedChange={(checked) =>
            void appStoreActions.updateSettings({ editorIndentGuides: checked ? 'all' : 'off' })
          }
        >
          {t('editorGutter.indent', 'Show Indent Guides')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={options.stickyScroll?.enabled !== false}
          onCheckedChange={(enabled) => editor.updateOptions({ stickyScroll: { enabled } })}
        >
          {t('editorGutter.sticky', 'Show Sticky Lines')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={options.renderWhitespace === 'all'}
          onCheckedChange={(checked) =>
            editor.updateOptions({ renderWhitespace: checked ? 'all' : 'none' })
          }
        >
          {t('editorGutter.whitespace', 'Show Whitespaces')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={options.minimap?.enabled === true}
          onCheckedChange={(editorMinimapEnabled) =>
            void appStoreActions.updateSettings({ editorMinimapEnabled })
          }
        >
          {t('editorGutter.minimap', 'Show Minimap')}
        </DropdownMenuCheckboxItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export function MonacoGutterActions({
  editor,
  line,
  canBlame
}: GutterProps & { canBlame: boolean }): React.JSX.Element {
  const t = useTranslate()
  const inlineBlame = useAppStoreKey('settings', (settings) => settings?.editorInlineBlame === true)
  const wrap = useAppStoreKey('settings', (settings) => settings?.editorWordWrap !== false)
  return (
    <>
      {canBlame && (
        <>
          <DropdownMenuCheckboxItem
            data-gutter-action="blame"
            checked={inlineBlame}
            onCheckedChange={(editorInlineBlame) => {
              if (editorInlineBlame && editor.getPosition()?.lineNumber !== line) {
                editor.setPosition({ lineNumber: line, column: 1 })
              }
              void appStoreActions.updateSettings({ editorInlineBlame })
            }}
          >
            {t('editorGutter.blame', 'Show Git Blame for Current Line')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
        </>
      )}
      <BookmarkActions editor={editor} line={line} />
      <DropdownMenuCheckboxItem
        data-gutter-action="wrap"
        checked={wrap}
        onCheckedChange={(editorWordWrap) =>
          void appStoreActions.updateSettings({ editorWordWrap })
        }
      >
        {t('editorGutter.wrap', 'Soft-Wrap')}
      </DropdownMenuCheckboxItem>
      <DropdownMenuItem
        data-gutter-action="wrap-settings"
        onSelect={() => {
          appStoreActions.openSettingsTarget({
            pane: 'general',
            repoId: null,
            sectionId: GENERAL_SETTING_ANCHORS.editorWrap
          })
          appStoreActions.openSettingsPage()
        }}
      >
        <Settings2 />
        {t('editorGutter.configureWrap', 'Configure Soft Wraps…')}
      </DropdownMenuItem>
      <AppearanceMenu editor={editor} />
      <DropdownMenuSeparator />
    </>
  )
}

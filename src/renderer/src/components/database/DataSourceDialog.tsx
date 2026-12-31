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
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { DataSource } from '../../../../shared/database'

export function DataSourceDialog({
  source,
  onSave,
  close
}: {
  source?: DataSource
  onSave: (source: DataSource) => void
  close: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState(source?.name ?? '')
  const [engine, setEngine] = useState<DataSource['engine']>(source?.engine ?? 'sqlite')
  const [file, setFile] = useState(source?.engine === 'sqlite' ? source.file : '')
  const server = source?.engine !== 'sqlite' ? source : undefined
  const [host, setHost] = useState(server?.host ?? '127.0.0.1')
  const [port, setPort] = useState(String(server?.port ?? 3306))
  const [database, setDatabase] = useState(server?.database ?? '')
  const [user, setUser] = useState(server?.user ?? '')
  const [error, setError] = useState('')
  const valid =
    engine === 'sqlite'
      ? file.trim()
      : host.trim() &&
        Number.isInteger(Number(port)) &&
        Number(port) > 0 &&
        Number(port) <= 65535 &&
        database.trim() &&
        user.trim()
  async function choose() {
    try {
      const picked = await window.api.database?.chooseFile()
      if (picked) {
        setFile(picked)
      }
    } catch (cause) {
      setError(String(cause))
    }
  }
  function save() {
    const id = source?.id ?? createNonSecureContextUuid()
    if (engine === 'sqlite') {
      onSave({
        id,
        engine,
        file: file.trim(),
        name: name.trim() || file.trim().split(/[\\/]/).at(-1) || 'SQLite'
      })
    } else {
      onSave({
        id,
        engine,
        host: host.trim(),
        port: Number(port),
        database: database.trim(),
        user: user.trim(),
        name: name.trim() || `${database.trim()} @ ${host.trim()}`
      })
    }
    close()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent scrollable>
        <DialogHeader>
          <DialogTitle>
            {source ? t('database.edit', 'Edit data source') : t('database.add', 'Add data source')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'database.privacy',
              'Saved for this workspace. Passwords are requested when connecting and never saved.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="db-engine">{t('database.engine', 'Driver')}</Label>
          <Select
            value={engine}
            onValueChange={(value) => {
              if (value === 'sqlite' || value === 'mysql' || value === 'postgresql') {
                setEngine(value)
                setPort(value === 'postgresql' ? '5432' : '3306')
              }
            }}
          >
            <SelectTrigger id="db-engine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sqlite">SQLite</SelectItem>
              <SelectItem value="mysql">MySQL</SelectItem>
              <SelectItem value="postgresql">PostgreSQL</SelectItem>
            </SelectContent>
          </Select>
          <Label htmlFor="db-name">{t('database.name', 'Name (optional)')}</Label>
          <Input
            id="db-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
          {engine === 'sqlite' ? (
            <>
              <Label htmlFor="db-file">{t('database.file', 'SQLite file')}</Label>
              <div className="flex gap-2">
                <Input
                  id="db-file"
                  value={file}
                  onChange={(e) => setFile(e.target.value)}
                  variant="code"
                  placeholder={t('database.fileHint', 'Absolute path or workspace-relative path')}
                />
                <Button variant="outline" onClick={() => void choose()}>
                  {t('database.browse', 'Browse…')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_6rem] gap-3">
                <Label htmlFor="db-host">{t('database.host', 'Host')}</Label>
                <Label htmlFor="db-port">{t('database.port', 'Port')}</Label>
                <Input id="db-host" value={host} onChange={(e) => setHost(e.target.value)} />
                <Input
                  id="db-port"
                  value={port}
                  type="number"
                  min={1}
                  max={65535}
                  onChange={(e) => setPort(e.target.value)}
                />
              </div>
              <Label htmlFor="db-catalog">{t('database.catalog', 'Database name')}</Label>
              <Input
                id="db-catalog"
                value={database}
                onChange={(e) => setDatabase(e.target.value)}
              />
              <Label htmlFor="db-user">{t('database.user', 'User')}</Label>
              <Input
                id="db-user"
                autoComplete="off"
                value={user}
                onChange={(e) => setUser(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t(
                  'database.jdbc',
                  'Requires JDK 11+ and a JDBC driver from your local Maven repository.'
                )}
              </p>
            </>
          )}
          {error && (
            <p role="alert" className="break-all text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('database.cancel', 'Cancel')}
          </Button>
          <Button disabled={!valid} onClick={save}>
            {t('database.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

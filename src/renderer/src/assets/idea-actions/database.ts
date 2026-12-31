import { createLucideIcon } from 'lucide-react'
import database from './database.json'
import { actionPaths } from './paths'

function action(entry: (typeof database)[keyof typeof database]) {
  return createLucideIcon(entry.icon, actionPaths(entry))
}

export const SQLiteSource = action(database.SQLiteSource)
export const MySqlSource = action(database.MySqlSource)
export const PostgreSqlSource = action(database.PostgreSqlSource)
export const DatabaseObject = action(database.DatabaseObject)
export const DatabaseSchema = action(database.DatabaseSchema)
export const TableGroup = action(database.TableGroup)
export const DatabaseTableIcon = action(database.DatabaseTableIcon)
export const DatabaseColumn = action(database.DatabaseColumn)
export const DataSourceSettings = action(database.DataSourceSettings)
export const ConnectSource = action(database.ConnectSource)
export const ReloadSchema = action(database.ReloadSchema)
export const SqlConsole = action(database.SqlConsole)
export const RunSql = action(database.RunSql)
export const CommitChanges = action(database.CommitChanges)
export const RollbackChanges = action(database.RollbackChanges)

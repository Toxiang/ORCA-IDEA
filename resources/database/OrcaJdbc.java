import java.io.*;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.*;
import java.util.concurrent.*;

class OrcaJdbc {
    private static volatile Statement current;

    private static String decode(String value) {
        return new String(Base64.getDecoder().decode(value), StandardCharsets.UTF_8);
    }

    private static String encode(String value) {
        if (value == null) return "-";
        return Base64.getEncoder().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }

    private static void error(Exception e) {
        System.out.println("error\t" + encode(e.getMessage()));
    }

    private static final class Preview {
        final String token = UUID.randomUUID().toString();
        final String schema, table, name;
        final boolean mysql;
        final List<String> columns = new ArrayList<>();
        final List<Integer> keys = new ArrayList<>(), writable = new ArrayList<>();
        final List<String[]> rows = new ArrayList<>();
        final List<Integer> types = new ArrayList<>();

        Preview(Connection db, String schema, String table) throws SQLException {
            this.schema = schema;
            this.table = table;
            mysql = db.getMetaData().getDatabaseProductName().equals("MySQL");
            name = quote(schema) + "." + quote(table);
        }

        String quote(String id) {
            String q = mysql ? "`" : "\"";
            return q + id.replace(q, q + q) + q;
        }

        // Recheck storage engine and key metadata under the row lock before writing.
        boolean describe(Connection db, ResultSetMetaData meta) throws SQLException {
            if (mysql && !schema.equals(db.getCatalog())) return false;
            String sql = mysql
                ? "SELECT COLUMN_NAME, EXTRA FROM information_schema.COLUMNS c JOIN information_schema.TABLES t USING (TABLE_SCHEMA,TABLE_NAME) WHERE BINARY c.TABLE_SCHEMA=? AND BINARY c.TABLE_NAME=? AND t.ENGINE='InnoDB' AND t.TABLE_TYPE='BASE TABLE' ORDER BY c.ORDINAL_POSITION"
                : "SELECT a.attname, CASE WHEN a.attgenerated='' AND a.attidentity='' THEN '' ELSE 'GENERATED' END FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON c.relnamespace=n.oid JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid WHERE n.nspname=? AND c.relname=? AND c.relkind='r' AND NOT c.relhassubclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum";
            Set<String> primary = new HashSet<>();
            try (ResultSet pk = db.getMetaData().getPrimaryKeys(mysql ? schema : db.getCatalog(), mysql ? null : schema, table)) {
                while (pk.next()) primary.add(pk.getString("COLUMN_NAME"));
            }
            if (primary.isEmpty()) return false;
            try (PreparedStatement s = db.prepareStatement(sql)) {
                s.setString(1, schema);
                s.setString(2, table);
                try (ResultSet fields = s.executeQuery()) {
                    while (fields.next()) {
                        int i = columns.size();
                        String column = fields.getString(1);
                        if (i >= meta.getColumnCount() || !column.equals(meta.getColumnLabel(i+1))) return false;
                        int type = meta.getColumnType(i+1);
                        if (binary(type)) return false;
                        types.add(type);
                        columns.add(column);
                        boolean supported = numeric(type) || type == Types.VARCHAR || type == Types.LONGVARCHAR || type == Types.CHAR;
                        if (primary.contains(column)) {
                            if (!supported) return false;
                            keys.add(i);
                        } else if (supported && fields.getString(2).isEmpty()) {
                            writable.add(i);
                        }
                    }
                }
            }
            return keys.size() == primary.size() && columns.size() == meta.getColumnCount() && !writable.isEmpty();
        }

        boolean numeric(int type) {
            return type == Types.INTEGER || type == Types.BIGINT || type == Types.SMALLINT ||
                type == Types.TINYINT || type == Types.NUMERIC || type == Types.DECIMAL;
        }

        void bind(PreparedStatement s, int index, int col, String value) throws SQLException {
            int type = types.get(col);
            if (value == null) s.setNull(index, type);
            else if (numeric(type)) s.setBigDecimal(index, new java.math.BigDecimal(value));
            else s.setString(index, value);
        }

        void bindKeys(PreparedStatement s, int start, String[] row) throws SQLException {
            for (int key : keys) bind(s, start++, key, row[key]);
        }

        String indices(List<Integer> indices) {
            StringJoiner result = new StringJoiner(",");
            for (int i : indices) result.add(Integer.toString(i));
            return result.toString();
        }

        String[] lockedRow(Connection db, String where, String[] old) throws SQLException {
            try (PreparedStatement s = db.prepareStatement("SELECT * FROM " + name + where + " LIMIT 2 FOR UPDATE")) {
                current = s;
                s.setQueryTimeout(15);
                bindKeys(s, 1, old);
                try (ResultSet rs = s.executeQuery()) {
                    if (!rs.next()) return null;
                    Preview now = new Preview(db, schema, table);
                    if (!now.describe(db, rs.getMetaData()) || !columns.equals(now.columns) ||
                        !types.equals(now.types) || !keys.equals(now.keys) || !writable.equals(now.writable)) return null;
                    String[] found = new String[columns.size()];
                    for (int i=0; i<found.length; i++) found[i] = rs.getString(i+1);
                    return rs.next() ? null : found;
                }
            }
        }

        String[] update(Connection db, int row, int col, String value) throws SQLException {
            String[] old = rows.get(row);
            StringJoiner filter = new StringJoiner(" AND ", " WHERE ", "");
            for (int key : keys) filter.add(quote(columns.get(key)) + "=?");
            String where = filter.toString();
            if (!Arrays.equals(old, lockedRow(db, where, old))) return null;
            try (PreparedStatement s = db.prepareStatement("UPDATE " + name + " SET " + quote(columns.get(col)) + "=?" + where)) {
                current = s;
                s.setQueryTimeout(15);
                bind(s, 1, col, value);
                bindKeys(s, 2, old);
                if (s.executeUpdate() != 1) return null;
            }
            return lockedRow(db, where, old);
        }
    }

    private static boolean binary(int type) {
        return type == Types.BLOB || type == Types.VARBINARY || type == Types.LONGVARBINARY || type == Types.BINARY;
    }

    private static Preview snapshot;
    private static boolean pending;
    private static boolean consoleMayOwnTransaction;

    private static void dispatch(Connection db, String[] parts) {
        try {
            String action = parts[0];
            if (pending) {
                if (!(action.equals("commit") || action.equals("rollback")) || !snapshot.token.equals(parts[1])) {
                    throw new SQLException("Missing or stale database transaction.");
                }
                if (action.equals("commit")) db.commit();
                else db.rollback();
                db.setAutoCommit(true);
                pending = false;
                snapshot = null;
                System.out.println(action.equals("commit") ? "committed" : "rolledBack");
            } else if (action.equals("stage")) {
                int row = Integer.parseInt(parts[2]), col = Integer.parseInt(parts[3]);
                if (snapshot == null || !snapshot.token.equals(parts[1]) || !snapshot.writable.contains(col)
                    || row < 0 || row >= snapshot.rows.size() || !db.getAutoCommit()) {
                    throw new SQLException("Invalid or stale edit. Preview the table again.");
                }
                db.setAutoCommit(false);
                String[] actual = snapshot.update(db, row, col, parts[4].equals("-") ? null : decode(parts[4]));
                if (actual == null) {
                    db.rollback();
                    db.setAutoCommit(true);
                    System.out.println("conflict");
                } else {
                    pending = true;
                    System.out.println("staged\t" + encode(actual[col]));
                }
            } else if (action.equals("preview")) {
                snapshot = null;
                Preview p = new Preview(db, decode(parts[2]), decode(parts[3]));
                execute(db, Integer.parseInt(parts[1]), "SELECT * FROM " + p.name, consoleMayOwnTransaction ? null : p);
            } else {
                String sql = decode(parts[1]);
                if (parts.length < 3) {
                    snapshot = null;
                    // Session control and temporary tables can invalidate transaction and metadata assumptions.
                    if (!sql.matches("(?is)^(SELECT|INSERT|DELETE|UPDATE|WITH|SHOW|DESCRIBE|CREATE\\s+TABLE|ALTER\\s+TABLE|DROP\\s+TABLE)\\b.*")) {
                        consoleMayOwnTransaction = true;
                    }
                }
                execute(db, Integer.parseInt(parts[0]), sql, null);
            }
        } catch (Exception e) {
            try {
                if (pending) throw e;
                if (!db.getAutoCommit()) {
                    db.rollback();
                    db.setAutoCommit(true);
                }
                error(e);
            } catch (Exception failure) {
                System.out.println("fatal\t" + encode(failure.getMessage()));
            }
        } finally {
            current = null;
        }
    }

    private static void execute(Connection connection, int limit, String sql, Preview preview) throws SQLException {
        try (Statement statement = connection.createStatement()) {
            current = statement;
            statement.setMaxRows(limit + 1);
            statement.setQueryTimeout(90);
            if (!statement.execute(sql)) {
                System.out.println("changes\t" + statement.getUpdateCount());
                return;
            }
            try (ResultSet rs = statement.getResultSet()) {
                ResultSetMetaData meta = rs.getMetaData();
                int count = meta.getColumnCount();
                if (preview != null) {
                    try {
                        if (!preview.describe(connection, meta)) preview = null;
                    } catch (SQLException unsupported) {
                        preview = null;
                    }
                }
                StringJoiner header = new StringJoiner(",");
                for (int i = 1; i <= count; i++) header.add(encode(meta.getColumnLabel(i)));
                StringBuilder rows = new StringBuilder(header.toString());
                int n = 0;
                boolean more = false;
                while (rs.next()) {
                    if (n++ >= limit || rows.length() >= 2700000) {
                        more = true;
                        break;
                    }
                    rows.append(';');
                    String[] values = preview == null ? null : new String[count];
                    for (int i = 1; i <= count; i++) {
                        if (i > 1) rows.append(',');
                        int type = meta.getColumnType(i);
                        if (binary(type)) {
                            byte[] bytes = rs.getBytes(i);
                            rows.append(encode(bytes == null ? null : "BLOB (" + bytes.length + " B)"));
                        } else {
                            String text = rs.getString(i);
                            if (values != null) values[i - 1] = text;
                            rows.append(encode(text));
                        }
                    }
                    if (preview != null) preview.rows.add(values);
                }
                if (preview != null) {
                    snapshot = preview;
                    rows.append('\t').append(preview.token).append('\t').append(preview.indices(preview.keys))
                        .append('\t').append(preview.indices(preview.writable));
                }
                System.out.println("rows\t" + more + "\t" + rows);
            }
        }
    }

    public static void main(String[] args) {
        ExecutorService worker = Executors.newSingleThreadExecutor();
        try (BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
            String[] config = input.readLine().split("\t", -1);
            DriverManager.setLoginTimeout(12);
            try (Connection connection = DriverManager.getConnection(decode(config[0]), decode(config[1]), decode(config[2]))) {
                config = null;
                String line;
                while ((line = input.readLine()) != null) {
                    if (line.equals("cancel")) {
                        Statement running = current;
                        if (running != null) running.cancel();
                    } else {
                        String[] parts = line.split("\t", -1);
                        worker.submit(() -> dispatch(connection, parts));
                    }
                }
            }
        } catch (Exception e) {
            error(e);
        } finally {
            worker.shutdownNow();
        }
    }
}

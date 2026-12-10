import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  const migrations = new URL('../drizzle/', import.meta.url);
  for (const f of readdirSync(migrations)
    .filter((n) => n.endsWith('.sql'))
    .sort())
    db.exec(readFileSync(new URL(f, migrations), 'utf8'));
  function stmt(text, params = []) {
    const prepare = () => db.prepare(text);
    return {
      bind: (...v) => stmt(text, v),
      all: () => ({ results: prepare().all(...params) }),
      first: () => prepare().get(...params) ?? null,
      run: () => ({ meta: { changes: Number(prepare().run(...params).changes) } }),
      execute() {
        return /^\s*SELECT\b/i.test(text) ? this.all() : this.run();
      },
    };
  }
  return {
    prepare: stmt,
    batch(queries) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = queries.map((q) => q.execute());
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close() {
      db.close();
    },
  };
}

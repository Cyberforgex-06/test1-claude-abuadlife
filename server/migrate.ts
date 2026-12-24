// Runs SQL migrations in order, then the idempotent seed. Used by tests and `npm run db:sql`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Db } from './db';
import { seedStatements } from './seed';

const DIR = join(__dirname, 'migrations');

export function migrationFiles(): Array<{ id: string; sql: string }> {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ id: f.replace(/\.sql$/, ''), sql: readFileSync(join(DIR, f), 'utf8') }));
}

/** Split a migration file into statements (our migrations contain no functions or quoted semicolons). */
export function statements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function migrate(db: Db): Promise<string[]> {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await db.query<{ id: string }>('SELECT id FROM schema_migrations')).map((r) => r.id));
  const applied: string[] = [];
  for (const m of migrationFiles()) {
    if (done.has(m.id)) continue;
    for (const s of statements(m.sql)) await db.query(s);
    await db.query('INSERT INTO schema_migrations (id) VALUES ($1)', [m.id]);
    applied.push(m.id);
  }
  for (const s of seedStatements()) await db.query(s);
  return applied;
}

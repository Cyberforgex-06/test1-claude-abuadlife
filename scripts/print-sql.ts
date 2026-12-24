import { migrationFiles, statements } from '../server/migrate';
import { seedStatements } from '../server/seed';
const out: string[] = [];
for (const m of migrationFiles()) { out.push(...statements(m.sql)); out.push(`INSERT INTO schema_migrations (id) VALUES ('${m.id}') ON CONFLICT DO NOTHING`); }
out.push(...seedStatements());
console.log(JSON.stringify(out));

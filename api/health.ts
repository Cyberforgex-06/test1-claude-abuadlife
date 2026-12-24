// GET /api/health – service status, database check, build version.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { neonDb } from '../server/db';
import { COMMIT, sendJson, VERSION } from '../server/http';

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  let database = 'ready';
  try {
    await neonDb().query('SELECT 1');
  } catch {
    database = 'unavailable';
  }
  sendJson(res, database === 'ready' ? 200 : 503, {
    service: 'abuad-life-api', database, version: VERSION, commit: COMMIT, region: process.env.VERCEL_REGION ?? 'local',
    time: new Date().toISOString(),
  });
}

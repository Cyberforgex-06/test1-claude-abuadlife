// Local end-to-end server: serves the built client from dist/ and the real API handlers on an in-memory Postgres (PGlite).
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { randomInt } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Db } from '../server/db';
import { migrate } from '../server/migrate';
import { dispatch, sessionUser } from '../server/handlers';
import { clearSessionCookie, readCookie, SESSION_COOKIE, sessionCookie } from '../server/auth';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const pg = new PGlite();
const db: Db = { async query(t, p = []) { return (await pg.query(t, p as any[])).rows as any[]; } };
const offsetMs = Number(process.env.CLOCK_OFFSET_MS || 0);

migrate(db).then(() => {
  createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://x');
    if (url.pathname === '/api/rpc' && req.method === 'POST') {
      let data = ''; for await (const c of req) data += c;
      const body = JSON.parse(data || '{}');
      const now = new Date(Date.now() + offsetMs);
      const token = readCookie(req.headers.cookie, SESSION_COOKIE);
      const r = await dispatch({ db, now, ip: '127.0.0.1', userId: await sessionUser(db, token, now), sessionToken: token, rand: () => randomInt(0, 1e9) / 1e9 }, body.action, body.payload);
      const h: Record<string, string> = { 'Content-Type': 'application/json' };
      if (r.session && 'token' in r.session) h['Set-Cookie'] = sessionCookie(r.session.token, false);
      if (r.session && 'clear' in r.session) h['Set-Cookie'] = clearSessionCookie(false);
      res.writeHead(r.status ?? 200, h); res.end(JSON.stringify(r.body)); return;
    }
    let file = join('dist', url.pathname === '/' ? 'index.html' : url.pathname);
    if (!extname(file) && existsSync(file + '.html')) file += '.html';
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  }).listen(4173, () => console.log('ready on http://localhost:4173'));
});

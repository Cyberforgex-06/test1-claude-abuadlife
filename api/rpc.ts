// POST /api/rpc  { action: string, payload?: object }
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomInt } from 'node:crypto';
import { clearSessionCookie, readCookie, SESSION_COOKIE, sessionCookie } from '../server/auth';
import { neonDb } from '../server/db';
import { dispatch, sessionUser } from '../server/handlers';
import { clientIp, isSecure, readBody, sendJson } from '../server/http';

const rand = () => randomInt(0, 1_000_000_000) / 1_000_000_000;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST' });
  // Simple CSRF guard: browsers can't send this header cross-site without a CORS preflight, which we never allow.
  if (req.headers['x-abuad-life'] !== '1') return sendJson(res, 403, { error: 'Missing client header' });

  let body: any;
  try {
    body = await readBody(req as any);
  } catch {
    return sendJson(res, 400, { error: 'Invalid request' });
  }
  const db = neonDb();
  const now = new Date();
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  const userId = await sessionUser(db, token, now);
  const result = await dispatch({ db, now, ip: clientIp(req), userId, sessionToken: token, rand }, String(body?.action ?? ''), body?.payload);

  const headers: Record<string, string> = {};
  if (result.session && 'token' in result.session) headers['Set-Cookie'] = sessionCookie(result.session.token, isSecure(req));
  if (result.session && 'clear' in result.session) headers['Set-Cookie'] = clearSessionCookie(isSecure(req));
  return sendJson(res, result.status ?? 200, result.body, headers);
}

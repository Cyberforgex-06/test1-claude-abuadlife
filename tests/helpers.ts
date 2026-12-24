import { PGlite } from '@electric-sql/pglite';
import { Db } from '../server/db';
import { migrate } from '../server/migrate';
import { Ctx, dispatch } from '../server/handlers';

export async function testDb(): Promise<Db> {
  const pg = new PGlite();
  const db: Db = { async query(text, params = []) { return (await pg.query(text, params as any[])).rows as any[]; } };
  await migrate(db);
  return db;
}

/** A tiny client that keeps a session like the browser does. */
export function player(db: Db, ip = '10.0.0.1') {
  let token: string | null = null;
  let userId: string | null = null;
  let seed = 42;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const call = async (action: string, payload: any = {}, now = new Date()) => {
    const { sessionUser } = await import('../server/handlers');
    userId = await sessionUser(db, token, now);
    const ctx: Ctx = { db, now, ip, userId, sessionToken: token, rand };
    const r = await dispatch(ctx, action, payload);
    if (r.session && 'token' in r.session) token = r.session.token;
    if (r.session && 'clear' in r.session) token = null;
    return { status: r.status ?? 200, body: r.body as any };
  };
  return { call };
}

export const AVATAR_M = { skin: 3, hair: 'fade', hairColour: 0, outfit: 1, glasses: false, facial: 'none' };
export const AVATAR_F = { skin: 5, hair: 'braids', hairColour: 1, outfit: 0, glasses: true, facial: 'none' };

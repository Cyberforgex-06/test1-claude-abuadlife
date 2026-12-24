// Tiny database interface so the same game code runs on Neon (production) and PGlite (tests).
import { neon } from '@neondatabase/serverless';

export interface Db {
  query<T = Record<string, any>>(text: string, params?: unknown[]): Promise<T[]>;
}

let cached: Db | null = null;

/** Neon serverless driver over HTTPS – one round trip per statement, ideal for Vercel functions. */
export function neonDb(): Db {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const sql = neon(url);
  cached = {
    async query(text, params = []) {
      return (await sql.query(text, params)) as any[];
    },
  };
  return cached;
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

// Shared HTTP glue for the Vercel functions in /api.
import type { IncomingMessage, ServerResponse } from 'node:http';

export const VERSION = process.env.APP_VERSION || '0.1.0';
export const COMMIT = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.APP_COMMIT || 'local').slice(0, 7);

export function clientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

export function isSecure(req: IncomingMessage): boolean {
  return req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL === '1';
}

export function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string | string[]> = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export async function readBody(req: IncomingMessage & { body?: unknown }, limit = 32_000): Promise<any> {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > limit) throw new Error('Body too large');
  }
  return data ? JSON.parse(data) : {};
}

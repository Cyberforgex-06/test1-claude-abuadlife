// Weekly allowance + loan job. Vercel Cron calls this on Mondays at 07:00 UTC (08:00 WAT)
// with "Authorization: Bearer <CRON_SECRET>". The CyberForgeX team can trigger it manually with the same header;
// running it twice in one week pays nothing extra.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { neonDb } from '../../server/db';
import { sendJson } from '../../server/http';
import { runWeekly } from '../../server/jobs';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return sendJson(res, 401, { error: 'Unauthorized' });
  const result = await runWeekly(neonDb(), new Date());
  sendJson(res, 200, result);
}

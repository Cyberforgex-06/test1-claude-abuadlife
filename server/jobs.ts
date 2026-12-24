// Weekly job (Vercel Cron, Mondays 08:00 WAT): allowance from home and LAPO loan repayments.
// Safe to run more than once: each payment can only happen once per character per week.
import { BACKGROUNDS, BackgroundId } from '../shared/data';
import { weekKey, weekNumber } from '../shared/rules';
import { Db } from './db';
import { asDate, ledgerEntry, repayLoan } from './game';

export async function runWeekly(db: Db, now: Date) {
  const period = weekKey(now);
  const chars = await db.query<{ id: string; background: BackgroundId; cgpa: string | null; loan_remaining: string; admitted_at: string }>(
    `SELECT id, background, cgpa, loan_remaining, admitted_at FROM characters WHERE background IS NOT NULL AND admitted_at < $1`,
    [now],
  );
  let allowances = 0;
  let repayments = 0;
  for (const c of chars) {
    // No allowance in the same week the character was admitted (they already got starting money).
    if (weekNumber(asDate(c.admitted_at)!, now) < 2) continue;
    const bg = BACKGROUNDS[c.background];
    const cgpa = c.cgpa === null ? null : Number(c.cgpa);
    const cut = c.background === 'nepo' && cgpa !== null && cgpa < 3.5;
    const amount = cut ? Math.round(bg.weekly * 0.75) : bg.weekly;
    const note = cut ? `Weekly allowance (cut by 25%: CGPA below 3.5)` : 'Weekly allowance from home';
    if ((await ledgerEntry(db, c.id, amount, 'allowance', note, period)) !== null) allowances++;

    const loan = Number(c.loan_remaining);
    if (loan > 0 && bg.loanWeekly > 0 && weekNumber(asDate(c.admitted_at)!, now) >= bg.loanStartsWeek) {
      if (await repayLoan(db, c.id, Math.min(bg.loanWeekly, loan), period)) repayments++;
    }
  }
  await db.query(`DELETE FROM rate_events WHERE at < $1`, [new Date(now.getTime() - 86400_000)]);
  await db.query(`DELETE FROM sessions WHERE expires_at < $1`, [now]);
  await db.query(
    `INSERT INTO job_runs (job, period, ran_at, paid) VALUES ('weekly', $1, $2, $3)
     ON CONFLICT (job, period) DO UPDATE SET ran_at = EXCLUDED.ran_at, paid = job_runs.paid + EXCLUDED.paid`,
    [period, now, allowances],
  );
  return { period, characters: chars.length, allowances, repayments };
}

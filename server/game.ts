// Character simulation on the server: needs over real time, travel, actions and the wallet ledger.
import { ACTION_BY_ID, BACKGROUNDS, BackgroundId, EAT_SECONDS, MENUS, Needs } from '../shared/data';
import { advanceNeeds, applyEffects, roomComfort } from '../shared/rules';
import { Db, isUniqueViolation } from './db';

export interface CharRow {
  id: string;
  user_id: string;
  name: string;
  avatar: any;
  department_id: string;
  level: number;
  study_history: string | null;
  cgpa: string | null;
  background: BackgroundId | null;
  trait: string | null;
  hostel_id: string | null;
  room_type_id: string | null;
  balance: string | number;
  loan_remaining: string | number;
  xp_academic: number;
  needs: Needs;
  needs_at: Date | string;
  status: 'awake' | 'sleeping';
  place_id: string | null;
  travel_to: string | null;
  arrive_at: Date | string | null;
  action_id: string | null;
  action_place: string | null;
  action_ends_at: Date | string | null;
  action_payload: any;
  admitted_at: Date | string | null;
  version: number;
  created_at: Date | string;
}

export const asDate = (v: Date | string | null): Date | null => (v === null ? null : v instanceof Date ? v : new Date(v));

export class GameError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** What finishing the current action does. Food effects come from the menu; other actions from ACTIONS. */
function actionOutcome(row: CharRow): { effects: Partial<Needs>; xp: number } {
  if (!row.action_id) return { effects: {}, xp: 0 };
  if (row.action_id === 'eat') {
    const item = (MENUS[row.action_place ?? ''] ?? []).find((i) => i.id === row.action_payload?.item);
    return { effects: item?.effects ?? {}, xp: 0 };
  }
  const def = ACTION_BY_ID[row.action_id];
  if (!def) return { effects: {}, xp: 0 };
  const mult = row.background ? BACKGROUNDS[row.background].xp : 1;
  return { effects: def.effects, xp: Math.round((def.xp ?? 0) * mult) };
}

/** Bring a character up to `now`: needs decay, arrival after travel, completion of a finished action. */
export function settle(row: CharRow, now: Date): CharRow {
  const out: CharRow = { ...row };
  const comfort = roomComfort(row.room_type_id);
  const endsAt = asDate(row.action_ends_at);
  const from = asDate(row.needs_at)!;

  if (row.action_id && endsAt && endsAt <= now) {
    const mid = endsAt < from ? from : endsAt;
    let needs = advanceNeeds(row.needs, from, mid, row.status, comfort);
    const { effects, xp } = actionOutcome(row);
    needs = applyEffects(needs, effects);
    out.needs = advanceNeeds(needs, mid, now, row.status, comfort);
    out.xp_academic = row.xp_academic + xp;
    out.action_id = null;
    out.action_place = null;
    out.action_ends_at = null;
    out.action_payload = null;
  } else {
    out.needs = advanceNeeds(row.needs, from, now, row.status, comfort);
  }
  out.needs_at = now;

  const arrive = asDate(row.arrive_at);
  if (row.travel_to && arrive && arrive <= now) {
    out.place_id = row.travel_to;
    out.travel_to = null;
    out.arrive_at = null;
  }
  return out;
}

export async function loadCharacter(db: Db, userId: string): Promise<CharRow | null> {
  const rows = await db.query<CharRow>('SELECT * FROM characters WHERE user_id = $1', [userId]);
  return rows[0] ?? null;
}

/** Save a settled character, guarded by its version number so two requests can't apply the same change twice. */
export async function saveCharacter(db: Db, row: CharRow): Promise<CharRow | null> {
  const rows = await db.query<CharRow>(
    `UPDATE characters SET needs = $3, needs_at = $4, status = $5, place_id = $6, travel_to = $7, arrive_at = $8,
       action_id = $9, action_place = $10, action_ends_at = $11, action_payload = $12, xp_academic = $13, version = version + 1
     WHERE id = $1 AND version = $2 RETURNING *`,
    [
      row.id, row.version, JSON.stringify(row.needs), asDate(row.needs_at), row.status, row.place_id, row.travel_to,
      asDate(row.arrive_at), row.action_id, row.action_place, asDate(row.action_ends_at),
      row.action_payload === null ? null : JSON.stringify(row.action_payload), row.xp_academic,
    ],
  );
  return rows[0] ?? null;
}

/**
 * Load, settle, apply `change`, save – retrying once if another request saved in between.
 * `change` may throw GameError to reject the request.
 */
export async function mutate(db: Db, userId: string, now: Date, change?: (row: CharRow) => CharRow | Promise<CharRow>): Promise<CharRow> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await loadCharacter(db, userId);
    if (!row) throw new GameError('No character yet', 409);
    let next = settle(row, now);
    if (change) next = await change(next);
    const saved = await saveCharacter(db, next);
    if (saved) return saved;
  }
  throw new GameError('Busy – please try again', 409);
}

// ---------------------------------------------------------------- wallet ledger

/**
 * Add (or with a negative amount, spend) virtual naira in one atomic statement.
 * The balance can never go below zero. With a `period`, the entry can only happen once (weekly payments).
 * Returns the new balance, or null if the character can't afford it or the period was already paid.
 */
export async function ledgerEntry(db: Db, characterId: string, amount: number, kind: string, note: string, period: string | null = null): Promise<number | null> {
  try {
    const rows = await db.query<{ balance_after: string }>(
      `WITH upd AS (
         UPDATE characters SET balance = balance + $2
         WHERE id = $1 AND balance + $2 >= 0
           AND ($5::text IS NULL OR NOT EXISTS (SELECT 1 FROM ledger WHERE character_id = $1 AND kind = $3 AND period = $5))
         RETURNING id, balance)
       INSERT INTO ledger (character_id, amount, kind, note, period, balance_after)
       SELECT id, $2, $3, $4, $5, balance FROM upd RETURNING balance_after`,
      [characterId, amount, kind, note, period],
    );
    return rows[0] ? Number(rows[0].balance_after) : null;
  } catch (err) {
    if (isUniqueViolation(err)) return null; // a concurrent run already paid this period
    throw err;
  }
}

/** Weekly LAPO loan repayment: lowers both the balance and the loan in one statement, once per week. */
export async function repayLoan(db: Db, characterId: string, amount: number, period: string): Promise<boolean> {
  try {
    const rows = await db.query(
      `WITH upd AS (
         UPDATE characters SET balance = balance - $2, loan_remaining = loan_remaining - $2
         WHERE id = $1 AND balance >= $2 AND loan_remaining >= $2
           AND NOT EXISTS (SELECT 1 FROM ledger WHERE character_id = $1 AND kind = 'loan' AND period = $3)
         RETURNING id, balance)
       INSERT INTO ledger (character_id, amount, kind, note, period, balance_after)
       SELECT id, -$2::bigint, 'loan', 'Family loan repayment', $3, balance FROM upd RETURNING id`,
      [characterId, amount, period],
    );
    return rows.length > 0;
  } catch (err) {
    if (isUniqueViolation(err)) return false;
    throw err;
  }
}

export { EAT_SECONDS };

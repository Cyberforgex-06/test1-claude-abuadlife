// Pure game rules shared by client (for display) and server (source of truth).
import {
  ACTION_BY_ID, ActionDef, AWAKE_RATES, BACKGROUNDS, BackgroundId, DEPARTMENTS, Gender, HOSTELS, NEEDS, Needs,
  Place, PLACE_BY_ID, ROOM_TYPES, SLEEP_RATES,
} from './data';

// ---------------------------------------------------------------- West Africa Time (UTC+1, no daylight saving)
const WAT_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WatTime { year: number; month: number; date: number; day: number; hour: number; minute: number }

export function wat(now: Date): WatTime {
  const d = new Date(now.getTime() + WAT_OFFSET_MS);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, date: d.getUTCDate(),
    day: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

export function isLectureHours(now: Date): boolean {
  const t = wat(now);
  return t.day >= 1 && t.day <= 5 && t.hour >= 8 && t.hour < 17;
}

export function season(now: Date): 'harmattan' | 'dry' | 'rainy' {
  const m = wat(now).month;
  if (m === 11 || m === 12 || m <= 2) return 'harmattan';
  if (m === 3) return 'dry';
  return 'rainy';
}

/** Start (as a UTC timestamp) of the WAT Monday 00:00 for the week containing `now`. */
export function watWeekStart(now: Date): number {
  const shifted = now.getTime() + WAT_OFFSET_MS;
  const dayStart = Math.floor(shifted / DAY_MS) * DAY_MS;
  const day = new Date(dayStart).getUTCDay(); // 0 = Sunday
  const sinceMonday = (day + 6) % 7;
  return dayStart - sinceMonday * DAY_MS - WAT_OFFSET_MS;
}

/** Stable key for a WAT week, e.g. "2026-12-21" (that week's Monday). */
export function weekKey(now: Date): string {
  const d = new Date(watWeekStart(now) + WAT_OFFSET_MS);
  return d.toISOString().slice(0, 10);
}

/** 1 = the week the character was created, 2 = the next week, … */
export function weekNumber(createdAt: Date, now: Date): number {
  return Math.floor((watWeekStart(now) - watWeekStart(createdAt)) / (7 * DAY_MS)) + 1;
}

// ---------------------------------------------------------------- age
export function ageOn(dob: string, now: Date): number {
  const [y, m, d] = dob.split('-').map(Number);
  const t = wat(now);
  let age = t.year - y;
  if (t.month < m || (t.month === m && t.date < d)) age -= 1;
  return age;
}

// ---------------------------------------------------------------- departments
export function levelsFor(departmentId: string): number[] {
  const dep = DEPARTMENTS.find((d) => d.id === departmentId);
  if (!dep) return [];
  return Array.from({ length: dep.years }, (_, i) => (i + 1) * 100);
}

// ---------------------------------------------------------------- questionnaire
/**
 * Questions 1–6 score 2/1/0 points (0–12 total). A random "life happens" swing of up to ±20%
 * of the maximum (±2.4 points) is added. Thresholds aim for roughly 25% Nepo, 50% Middle, 25% LAPO.
 */
export const QUIZ_THRESHOLDS = { nepo: 7.6, lapo: 4.4 };

export function scoreQuiz(answers: number[], rand: () => number): BackgroundId {
  let score = 0;
  for (let i = 0; i < 6; i++) score += 2 - answers[i];
  score += (rand() * 2 - 1) * 2.4;
  if (score >= QUIZ_THRESHOLDS.nepo) return 'nepo';
  if (score <= QUIZ_THRESHOLDS.lapo) return 'lapo';
  return 'middle';
}

export function validQuizAnswers(answers: unknown): answers is number[] {
  if (!Array.isArray(answers) || answers.length !== 7) return false;
  return answers.every((a, i) => Number.isInteger(a) && a >= 0 && a < (i === 6 ? 5 : 3));
}

/** Hostel + room type pairs a new character may be allocated, in random order. */
export function allocationCandidates(background: BackgroundId, gender: Gender, rand: () => number): Array<[string, string]> {
  const rooms = BACKGROUNDS[background].rooms;
  const out: Array<[string, string]> = [];
  for (const h of HOSTELS) {
    if (h.gender !== gender) continue;
    for (const r of h.rooms) if (rooms.includes(r)) out.push([h.id, r]);
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------- needs
const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** Real-time hours at full rate before the gentler "away" rate (25%) applies. */
export const ACTIVE_WINDOW_HOURS = 2;
export const AWAY_RATE = 0.25;

/**
 * Advance needs from `from` to `to`. While awake, the first 2 hours run at full rate and the rest at 25%,
 * so a day away from the game never wrecks a character. Sleeping restores energy scaled by room comfort.
 */
export function advanceNeeds(needs: Needs, from: Date, to: Date, status: 'awake' | 'sleeping', comfort = 1): Needs {
  const hours = Math.max(0, (to.getTime() - from.getTime()) / 3_600_000);
  if (hours === 0) return { ...needs };
  const out = { ...needs };
  if (status === 'sleeping') {
    for (const n of NEEDS) {
      const rate = n === 'energy' ? SLEEP_RATES.energy * comfort : SLEEP_RATES[n];
      out[n] = clamp(out[n] + rate * hours);
    }
    return out;
  }
  const full = Math.min(hours, ACTIVE_WINDOW_HOURS);
  const away = Math.max(0, hours - ACTIVE_WINDOW_HOURS);
  for (const n of NEEDS) out[n] = clamp(out[n] + AWAKE_RATES[n] * (full + away * AWAY_RATE));
  return out;
}

export function applyEffects(needs: Needs, effects: Partial<Needs>): Needs {
  const out = { ...needs };
  for (const [k, v] of Object.entries(effects)) out[k as keyof Needs] = clamp(out[k as keyof Needs] + (v ?? 0));
  return out;
}

/** Overall mood 0–100. Stress counts inverted. "Grit" softens the pull of low needs. */
export function mood(needs: Needs, trait?: string | null): number {
  let total = 0;
  for (const n of NEEDS) {
    let v = n === 'stress' ? 100 - needs[n] : needs[n];
    if (trait === 'Grit' && v < 50) v = v + (50 - v) * 0.3;
    total += v;
  }
  return Math.round(total / NEEDS.length);
}

export function moodLabel(m: number): string {
  if (m >= 80) return 'Feeling great';
  if (m >= 60) return 'Doing fine';
  if (m >= 40) return 'A bit off';
  if (m >= 20) return 'Struggling';
  return 'Really low';
}

// ---------------------------------------------------------------- movement
export const WALK_SPEED = 6; // m/s – a brisk campus walk, sped up so trips stay short in real time

export function distance(a: Place, b: Place): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function travelSeconds(fromId: string, toId: string): number {
  const a = PLACE_BY_ID[fromId];
  const b = PLACE_BY_ID[toId];
  if (!a || !b || a.id === b.id) return 0;
  return Math.round(Math.max(5, Math.min(60, distance(a, b) / WALK_SPEED)));
}

// ---------------------------------------------------------------- actions
export interface ActorContext { hostelPlace: string | null; collegePlace: string | null }

export function actionAllowed(action: ActionDef, placeId: string, ctx: ActorContext, now: Date): { ok: boolean; reason?: string } {
  const place = PLACE_BY_ID[placeId];
  if (!place) return { ok: false, reason: 'Unknown place' };
  if (action.where === 'own-hostel' && placeId !== ctx.hostelPlace) return { ok: false, reason: 'Only in your own hostel' };
  if (action.where === 'own-college' && placeId !== ctx.collegePlace) return { ok: false, reason: "Only at your department's college" };
  if (Array.isArray(action.where) && !action.where.includes(place.kind)) return { ok: false, reason: 'Not available here' };
  if (action.lectureHours && !isLectureHours(now)) return { ok: false, reason: 'Lectures run 8 am–5 pm, Monday to Friday' };
  return { ok: true };
}

export function actionsAt(placeId: string, ctx: ActorContext, now: Date) {
  return Object.values(ACTION_BY_ID).map((a) => ({ action: a, ...actionAllowed(a, placeId, ctx, now) }))
    .filter((r) => r.ok || r.action.where === 'own-college' && placeId === ctx.collegePlace);
}

export function roomComfort(roomTypeId: string | null): number {
  return ROOM_TYPES.find((r) => r.id === roomTypeId)?.comfort ?? 1;
}

export function formatNaira(n: number): string {
  return '₦' + Math.round(n).toLocaleString('en-NG');
}

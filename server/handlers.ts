// RPC handlers for ABUAD LIFE. Every game rule is checked here; the client is never trusted.
import {
  ACTION_BY_ID, ADULT_AGE, AvatarRecipe, BACKGROUNDS, BackgroundId, DEPARTMENTS, EAT_SECONDS, HAIR_COLOURS,
  HAIR_STYLES_FEMALE, HAIR_STYLES_MALE, HOSTELS, MENUS, MIN_AGE, NAME_RULE, OUTFIT_COLOURS, PLACE_BY_ID,
  SKIN_TONES, START_NEEDS, STUDY_HISTORY, TRAITS, USERNAME_RULE,
} from '../shared/data';
import { actionAllowed, ageOn, allocationCandidates, levelsFor, scoreQuiz, travelSeconds, validQuizAnswers } from '../shared/rules';
import { hashPassword, hmac, newCode, newToken, sha256, SESSION_DAYS, verifyPassword } from './auth';
import { Db, isUniqueViolation } from './db';
import { emailConfigured, sendVerificationCode } from './email';
import { asDate, CharRow, GameError, ledgerEntry, loadCharacter, mutate, settle } from './game';

export interface Ctx {
  db: Db;
  now: Date;
  ip: string;
  userId: string | null;
  sessionToken: string | null;
  rand: () => number;
}

export interface Result {
  body: unknown;
  status?: number;
  session?: { token: string } | { clear: true };
}

interface UserRow {
  id: string; username: string; email: string; password_hash: string; gender: 'male' | 'female'; dob: string | Date;
  guardian_consent_at: string | null; email_verified_at: string | null; status: string; role: string; created_at: string;
}

const CODE_MINUTES = 15;

const dobString = (v: string | Date) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function str(v: unknown, max = 200): string {
  if (typeof v !== 'string') throw new GameError('Missing or invalid field');
  const s = v.trim();
  if (s.length === 0 || s.length > max) throw new GameError('Missing or invalid field');
  return s;
}

async function rateLimit(ctx: Ctx, key: string, max: number, windowMinutes: number): Promise<void> {
  const rows = await ctx.db.query<{ n: string }>(
    `SELECT count(*) AS n FROM rate_events WHERE key = $1 AND at > $2`,
    [key, new Date(ctx.now.getTime() - windowMinutes * 60_000)],
  );
  if (Number(rows[0].n) >= max) throw new GameError('Too many attempts. Wait a few minutes and try again.', 429);
  await ctx.db.query(`INSERT INTO rate_events (key, at) VALUES ($1, $2)`, [key, ctx.now]);
}

async function currentUser(ctx: Ctx): Promise<UserRow> {
  if (!ctx.userId) throw new GameError('Please log in', 401);
  const rows = await ctx.db.query<UserRow>('SELECT * FROM users WHERE id = $1', [ctx.userId]);
  const user = rows[0];
  if (!user) throw new GameError('Please log in', 401);
  if (user.status !== 'active') throw new GameError('This account is suspended. Contact the CyberForgeX team.', 403);
  return user;
}

async function verifiedUser(ctx: Ctx): Promise<UserRow> {
  const user = await currentUser(ctx);
  if (!user.email_verified_at) throw new GameError('Verify your email first', 403);
  return user;
}

async function createSession(ctx: Ctx, userId: string): Promise<string> {
  const token = newToken();
  await ctx.db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`, [
    sha256(token), userId, new Date(ctx.now.getTime() + SESSION_DAYS * 86400_000),
  ]);
  return token;
}

async function issueCode(ctx: Ctx, user: { id: string; email: string; username: string }) {
  const code = newCode();
  await ctx.db.query(
    `INSERT INTO verification_codes (user_id, code_hash, expires_at, attempts, sent_at) VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = EXCLUDED.sent_at`,
    [user.id, hmac(`${user.id}:${code}`), new Date(ctx.now.getTime() + CODE_MINUTES * 60_000), ctx.now],
  );
  const { sent } = await sendVerificationCode(user.email, user.username, code);
  // Test campus mode: no email provider configured, so the code is returned and shown on screen.
  return sent ? { emailSent: true } : { emailSent: false, testCode: code };
}

// ---------------------------------------------------------------- public state

export async function stateFor(ctx: Ctx, user: UserRow, char: CharRow | null) {
  const age = ageOn(dobString(user.dob), ctx.now);
  let ledger: unknown[] = [];
  if (char) {
    ledger = await ctx.db.query(
      `SELECT amount, kind, note, balance_after, created_at FROM ledger WHERE character_id = $1 ORDER BY id DESC LIMIT 30`,
      [char.id],
    );
  }
  return {
    serverNow: ctx.now.getTime(),
    testMode: !emailConfigured(),
    user: {
      username: user.username, email: user.email, gender: user.gender, age, adult: age >= ADULT_AGE,
      verified: Boolean(user.email_verified_at), role: user.role,
    },
    character: char && {
      name: char.name, avatar: char.avatar, departmentId: char.department_id, level: char.level,
      cgpa: char.cgpa === null ? null : Number(char.cgpa), background: char.background, trait: char.trait,
      hostelId: char.hostel_id, roomTypeId: char.room_type_id, balance: Number(char.balance),
      loanRemaining: Number(char.loan_remaining), xp: char.xp_academic, needs: char.needs,
      needsAt: asDate(char.needs_at)!.getTime(), status: char.status, placeId: char.place_id,
      travelTo: char.travel_to, arriveAt: asDate(char.arrive_at)?.getTime() ?? null,
      action: char.action_id
        ? { id: char.action_id, place: char.action_place, endsAt: asDate(char.action_ends_at)!.getTime(), payload: char.action_payload }
        : null,
      admittedAt: asDate(char.admitted_at)?.getTime() ?? null,
    },
    ledger,
  };
}

// ---------------------------------------------------------------- validation helpers

function validAvatar(v: any, gender: 'male' | 'female'): AvatarRecipe {
  const styles: readonly string[] = gender === 'male' ? HAIR_STYLES_MALE : HAIR_STYLES_FEMALE;
  const int = (x: unknown, max: number) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < max;
  if (!v || typeof v !== 'object') throw new GameError('Invalid avatar');
  const facial = v.facial ?? 'none';
  if (
    !int(v.skin, SKIN_TONES.length) || !int(v.hairColour, HAIR_COLOURS.length) || !int(v.outfit, OUTFIT_COLOURS.length) ||
    !styles.includes(v.hair) || typeof v.glasses !== 'boolean' || !['none', 'moustache', 'beard'].includes(facial) ||
    (gender === 'female' && facial !== 'none')
  ) throw new GameError('Invalid avatar');
  return { v: 1, skin: v.skin, hair: v.hair, hairColour: v.hairColour, outfit: v.outfit, glasses: v.glasses, facial };
}

function characterContext(char: CharRow) {
  const hostel = HOSTELS.find((h) => h.id === char.hostel_id);
  const dept = DEPARTMENTS.find((d) => d.id === char.department_id);
  return { hostelPlace: hostel?.place ?? null, collegePlace: dept?.college ?? null };
}

function requireIdle(char: CharRow) {
  if (!char.background) throw new GameError('Finish your admission first');
  if (char.status === 'sleeping') throw new GameError("You're asleep. Wake up first.");
  if (char.travel_to) throw new GameError("You're still on your way");
  if (char.action_id) throw new GameError("You're busy with something");
}

// ---------------------------------------------------------------- handlers

type Handler = (ctx: Ctx, p: any) => Promise<Result>;

export const handlers: Record<string, Handler> = {
  async signup(ctx, p) {
    const username = str(p.username, 24);
    if (!USERNAME_RULE.test(username)) throw new GameError('Usernames are 3–24 letters, numbers or underscores');
    const email = str(p.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new GameError('Enter a valid email address');
    const password = typeof p.password === 'string' ? p.password : '';
    if (password.length < 8 || password.length > 128) throw new GameError('Passwords need at least 8 characters');
    if (p.gender !== 'male' && p.gender !== 'female') throw new GameError('Choose male or female (used for hostel allocation)');
    const dob = str(p.dob, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(Date.parse(dob))) throw new GameError('Enter your date of birth');
    const age = ageOn(dob, ctx.now);
    if (age < MIN_AGE || age > 100) throw new GameError(`You need to be at least ${MIN_AGE} to play`);
    if (age < ADULT_AGE && p.guardianConsent !== true) {
      throw new GameError('Players under 18 need a parent or guardian to agree to the Terms and Privacy Policy');
    }
    if (p.acceptTerms !== true) throw new GameError('Please accept the Terms, Privacy Policy and Community Guidelines');

    const ipHash = hmac(`ip:${ctx.ip}`);
    await rateLimit(ctx, `signup:${ipHash}`, 5, 60);
    const passwordHash = await hashPassword(password);
    let user: UserRow;
    try {
      [user] = await ctx.db.query<UserRow>(
        `INSERT INTO users (username, email, password_hash, gender, dob, guardian_consent_at, terms_accepted_at, signup_ip_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [username, email, passwordHash, p.gender, dob, age < ADULT_AGE ? ctx.now : null, ctx.now, ipHash],
      );
    } catch (err) {
      if (isUniqueViolation(err)) throw new GameError('That username or email is already registered');
      throw err;
    }
    const delivery = await issueCode(ctx, user);
    const token = await createSession(ctx, user.id);
    return { body: { ok: true, ...delivery }, session: { token } };
  },

  async verify(ctx, p) {
    const user = await currentUser(ctx);
    if (user.email_verified_at) return { body: { ok: true } };
    const code = str(p.code, 6);
    const rows = await ctx.db.query<{ code_hash: string; expires_at: string; attempts: number }>(
      `UPDATE verification_codes SET attempts = attempts + 1 WHERE user_id = $1 RETURNING code_hash, expires_at, attempts`,
      [user.id],
    );
    const row = rows[0];
    if (!row) throw new GameError('Request a new code');
    if (row.attempts > 5) throw new GameError('Too many wrong codes. Request a new one.');
    if (new Date(row.expires_at) < ctx.now) throw new GameError('That code has expired. Request a new one.');
    if (row.code_hash !== hmac(`${user.id}:${code}`)) throw new GameError("That code isn't right");
    await ctx.db.query(`UPDATE users SET email_verified_at = $2 WHERE id = $1`, [user.id, ctx.now]);
    await ctx.db.query(`DELETE FROM verification_codes WHERE user_id = $1`, [user.id]);
    return { body: { ok: true } };
  },

  async resendCode(ctx) {
    const user = await currentUser(ctx);
    if (user.email_verified_at) return { body: { ok: true } };
    const recent = await ctx.db.query(`SELECT 1 FROM verification_codes WHERE user_id = $1 AND sent_at > $2`, [
      user.id, new Date(ctx.now.getTime() - 60_000),
    ]);
    if (recent.length) throw new GameError('Wait a minute before asking for another code', 429);
    return { body: { ok: true, ...(await issueCode(ctx, user)) } };
  },

  async login(ctx, p) {
    const login = str(p.login, 254).toLowerCase();
    const password = typeof p.password === 'string' ? p.password : '';
    await rateLimit(ctx, `login:${hmac(`ip:${ctx.ip}`)}:${login}`, 10, 15);
    const rows = await ctx.db.query<UserRow>(`SELECT * FROM users WHERE lower(username) = $1 OR lower(email) = $1`, [login]);
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) throw new GameError('Wrong username/email or password', 401);
    if (user.status !== 'active') throw new GameError('This account is suspended. Contact the CyberForgeX team.', 403);
    return { body: { ok: true }, session: { token: await createSession(ctx, user.id) } };
  },

  async logout(ctx) {
    if (ctx.sessionToken) await ctx.db.query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(ctx.sessionToken)]);
    return { body: { ok: true }, session: { clear: true } };
  },

  async me(ctx) {
    const user = await currentUser(ctx);
    let char = await loadCharacter(ctx.db, user.id);
    if (char?.background) char = await mutate(ctx.db, user.id, ctx.now);
    return { body: await stateFor(ctx, user, char) };
  },

  async createCharacter(ctx, p) {
    const user = await verifiedUser(ctx);
    if (await loadCharacter(ctx.db, user.id)) throw new GameError('You already have a character', 409);
    const name = str(p.name, 30);
    if (!NAME_RULE.test(name)) throw new GameError('Character names use letters, spaces, apostrophes and hyphens');
    const avatar = validAvatar(p.avatar, user.gender);
    const dept = DEPARTMENTS.find((d) => d.id === p.departmentId);
    if (!dept) throw new GameError('Choose a department');
    if (!levelsFor(dept.id).includes(p.level)) throw new GameError('Choose a level that exists for your department');
    let cgpa: number | null = null;
    let history: string | null = null;
    if (p.level > 100) {
      const band = STUDY_HISTORY.find((h) => h.id === p.studyHistory);
      if (!band) throw new GameError('Tell us how your studies have gone so far');
      history = band.id;
      cgpa = Math.round((band.cgpa[0] + ctx.rand() * (band.cgpa[1] - band.cgpa[0])) * 100) / 100;
    }
    try {
      await ctx.db.query(
        `INSERT INTO characters (user_id, name, avatar, department_id, level, study_history, cgpa, needs, needs_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [user.id, name, JSON.stringify(avatar), dept.id, p.level, history, cgpa, JSON.stringify(START_NEEDS), ctx.now],
      );
    } catch (err) {
      if (isUniqueViolation(err)) throw new GameError('You already have a character', 409);
      throw err;
    }
    return handlers.me(ctx, {});
  },

  async quiz(ctx, p) {
    const user = await verifiedUser(ctx);
    const char = await loadCharacter(ctx.db, user.id);
    if (!char) throw new GameError('Create your character first');
    if (char.background) throw new GameError('Your family background is already decided', 409);

    let answers: number[];
    if (p.surprise === true) {
      answers = [0, 1, 2, 3, 4, 5].map(() => Math.floor(ctx.rand() * 3)).concat(Math.floor(ctx.rand() * 5));
    } else {
      if (!validQuizAnswers(p.answers)) throw new GameError('Answer all seven questions');
      answers = p.answers;
    }
    const background: BackgroundId = scoreQuiz(answers, ctx.rand);
    const trait = TRAITS[answers[6]];

    // Allocate a bed: try the background's room types in this gender's hostels, then any free bed.
    let allocated: { hostel_id: string; room_type_id: string } | undefined;
    for (const [hostelId, roomId] of allocationCandidates(background, user.gender, ctx.rand)) {
      const rows = await ctx.db.query<{ hostel_id: string; room_type_id: string }>(
        `UPDATE hostel_rooms hr SET beds_taken = beds_taken + 1 FROM room_types rt
         WHERE hr.hostel_id = $1 AND hr.room_type_id = $2 AND rt.id = hr.room_type_id AND rt.enabled AND hr.beds_taken < hr.beds_total
         RETURNING hr.hostel_id, hr.room_type_id`,
        [hostelId, roomId],
      );
      if (rows[0]) { allocated = rows[0]; break; }
    }
    if (!allocated) {
      const rows = await ctx.db.query<{ hostel_id: string; room_type_id: string }>(
        `UPDATE hostel_rooms SET beds_taken = beds_taken + 1 WHERE (hostel_id, room_type_id) = (
           SELECT hr.hostel_id, hr.room_type_id FROM hostel_rooms hr JOIN hostels h ON h.id = hr.hostel_id JOIN room_types rt ON rt.id = hr.room_type_id
           WHERE h.gender = $1 AND rt.enabled AND hr.beds_taken < hr.beds_total ORDER BY rt.fee LIMIT 1)
         AND beds_taken < beds_total RETURNING hostel_id, room_type_id`,
        [user.gender],
      );
      allocated = rows[0];
    }
    if (!allocated) throw new GameError('Every hostel is full right now. The CyberForgeX team has been told.', 503);

    const bg = BACKGROUNDS[background];
    const hostel = HOSTELS.find((h) => h.id === allocated!.hostel_id)!;
    const updated = await ctx.db.query(
      `UPDATE characters SET background = $2, trait = $3, quiz_answers = $4, hostel_id = $5, room_type_id = $6, loan_remaining = $7,
         place_id = $8, needs = $9, needs_at = $10, admitted_at = $10, version = version + 1
       WHERE id = $1 AND background IS NULL RETURNING id`,
      [char.id, background, trait, JSON.stringify(answers), allocated.hostel_id, allocated.room_type_id, bg.loan, hostel.place,
        JSON.stringify(START_NEEDS), ctx.now],
    );
    if (!updated.length) {
      await ctx.db.query(`UPDATE hostel_rooms SET beds_taken = beds_taken - 1 WHERE hostel_id = $1 AND room_type_id = $2`, [
        allocated.hostel_id, allocated.room_type_id,
      ]);
      throw new GameError('Your family background is already decided', 409);
    }
    await ledgerEntry(ctx.db, char.id, bg.start, 'start', 'Money from home for resumption', 'start');
    if (bg.loan > 0) {
      await ctx.db.query(
        `INSERT INTO ledger (character_id, amount, kind, note, period, balance_after) SELECT id, 0, 'loan-start', $2, 'loan-start', balance FROM characters WHERE id = $1`,
        [char.id, `Family loan of ₦${bg.loan.toLocaleString('en-NG')} (repaid ₦${bg.loanWeekly.toLocaleString('en-NG')} a week from week ${bg.loanStartsWeek})`],
      );
    }
    return handlers.me(ctx, {});
  },

  async travel(ctx, p) {
    const user = await verifiedUser(ctx);
    const to = str(p.to, 40);
    if (!PLACE_BY_ID[to]) throw new GameError('Unknown place');
    const saved = await mutate(ctx.db, user.id, ctx.now, (c) => {
      requireIdle(c);
      if (c.place_id === to) throw new GameError("You're already here");
      const secs = travelSeconds(c.place_id ?? to, to);
      return { ...c, travel_to: to, arrive_at: new Date(ctx.now.getTime() + secs * 1000) };
    });
    return { body: await stateFor(ctx, user, saved) };
  },

  async act(ctx, p) {
    const user = await verifiedUser(ctx);
    const def = ACTION_BY_ID[str(p.actionId, 40)];
    if (!def) throw new GameError('Unknown action');
    const saved = await mutate(ctx.db, user.id, ctx.now, (c) => {
      requireIdle(c);
      const allowed = actionAllowed(def, c.place_id ?? '', characterContext(c), ctx.now);
      if (!allowed.ok) throw new GameError(allowed.reason ?? 'Not possible here');
      return { ...c, action_id: def.id, action_place: c.place_id, action_ends_at: new Date(ctx.now.getTime() + def.seconds * 1000), action_payload: null };
    });
    return { body: await stateFor(ctx, user, saved) };
  },

  async buy(ctx, p) {
    const user = await verifiedUser(ctx);
    const char = await loadCharacter(ctx.db, user.id);
    if (!char) throw new GameError('No character yet');
    const item = (MENUS[char.place_id ?? ''] ?? []).find((i) => i.id === p.itemId);
    if (!item) throw new GameError("That isn't sold here");
    // Check the character can start eating before taking any money.
    requireIdle(settle(char, ctx.now));
    const paid = await ledgerEntry(ctx.db, char.id, -item.price, 'food', `${item.name} at ${PLACE_BY_ID[char.place_id!].name}`);
    if (paid === null) throw new GameError("You don't have enough money for that");
    try {
      const saved = await mutate(ctx.db, user.id, ctx.now, (c) => {
        requireIdle(c);
        if (c.place_id !== char.place_id) throw new GameError('You moved');
        return { ...c, action_id: 'eat', action_place: c.place_id, action_ends_at: new Date(ctx.now.getTime() + EAT_SECONDS * 1000), action_payload: { item: item.id } };
      });
      return { body: await stateFor(ctx, user, saved) };
    } catch (err) {
      await ledgerEntry(ctx.db, char.id, item.price, 'refund', `Refund: ${item.name}`);
      throw err;
    }
  },

  async sleep(ctx) {
    const user = await verifiedUser(ctx);
    const saved = await mutate(ctx.db, user.id, ctx.now, (c) => {
      requireIdle(c);
      if (c.place_id !== characterContext(c).hostelPlace) throw new GameError('You can only sleep in your own hostel');
      return { ...c, status: 'sleeping' };
    });
    return { body: await stateFor(ctx, user, saved) };
  },

  async wake(ctx) {
    const user = await verifiedUser(ctx);
    const saved = await mutate(ctx.db, user.id, ctx.now, (c) => ({ ...c, status: 'awake' }));
    return { body: await stateFor(ctx, user, saved) };
  },

  async exportData(ctx) {
    const user = await currentUser(ctx);
    const char = await loadCharacter(ctx.db, user.id);
    const ledger = char ? await ctx.db.query(`SELECT amount, kind, note, period, balance_after, created_at FROM ledger WHERE character_id = $1 ORDER BY id`, [char.id]) : [];
    const { password_hash: _ignored, ...account } = user as any;
    return { body: { exportedAt: ctx.now.toISOString(), account, character: char, ledger } };
  },

  async deleteAccount(ctx, p) {
    const user = await currentUser(ctx);
    if (!(await verifyPassword(typeof p.password === 'string' ? p.password : '', user.password_hash))) {
      throw new GameError('Wrong password', 401);
    }
    const char = await loadCharacter(ctx.db, user.id);
    if (char?.hostel_id && char.room_type_id) {
      await ctx.db.query(`UPDATE hostel_rooms SET beds_taken = greatest(beds_taken - 1, 0) WHERE hostel_id = $1 AND room_type_id = $2`, [
        char.hostel_id, char.room_type_id,
      ]);
    }
    await ctx.db.query(`DELETE FROM users WHERE id = $1`, [user.id]);
    return { body: { ok: true }, session: { clear: true } };
  },
};

export async function dispatch(ctx: Ctx, action: string, payload: unknown): Promise<Result> {
  const handler = Object.prototype.hasOwnProperty.call(handlers, action) ? handlers[action] : undefined;
  if (!handler) return { status: 404, body: { error: 'Unknown action' } };
  try {
    return await handler(ctx, payload ?? {});
  } catch (err) {
    if (err instanceof GameError) return { status: err.status, body: { error: err.message } };
    console.error(err);
    return { status: 500, body: { error: 'Something went wrong on our side. Try again.' } };
  }
}

/** Resolve the session cookie to a user id. */
export async function sessionUser(db: Db, token: string | null, now: Date): Promise<string | null> {
  if (!token) return null;
  const rows = await db.query<{ user_id: string }>(`SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > $2`, [sha256(token), now]);
  return rows[0]?.user_id ?? null;
}

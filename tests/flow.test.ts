import { describe, expect, it } from 'vitest';
import { HOSTELS, PLACE_BY_ID } from '../shared/data';
import { runWeekly } from '../server/jobs';
import { AVATAR_F, AVATAR_M, player, testDb } from './helpers';

const NOW = new Date('2026-12-21T09:00:00Z'); // Monday 10:00 WAT
const later = (mins: number, from = NOW) => new Date(from.getTime() + mins * 60_000);

async function onboard(db: any, opts: { username: string; gender: 'male' | 'female'; dob?: string; answers?: number[]; ip?: string }) {
  const p = player(db, opts.ip);
  const s = await p.call('signup', {
    username: opts.username, email: `${opts.username}@example.com`, password: 'campuslife1', gender: opts.gender,
    dob: opts.dob ?? '2005-03-10', guardianConsent: true, acceptTerms: true,
  }, NOW);
  expect(s.status).toBe(200);
  expect(s.body.testCode).toMatch(/^\d{6}$/);
  expect((await p.call('verify', { code: s.body.testCode }, NOW)).status).toBe(200);
  const c = await p.call('createCharacter', {
    name: 'Tolu Ade', avatar: opts.gender === 'male' ? AVATAR_M : AVATAR_F, departmentId: 'csc', level: 200, studyHistory: 'okay',
  }, NOW);
  expect(c.status).toBe(200);
  const q = await p.call('quiz', { answers: opts.answers ?? [1, 1, 1, 1, 1, 1, 0] }, NOW);
  expect(q.status).toBe(200);
  return { p, state: q.body };
}

describe('sign-up to admission', () => {
  it('rejects bad sign-ups', async () => {
    const db = await testDb();
    const p = player(db);
    const base = { username: 'ada_l', email: 'ada@example.com', password: 'campuslife1', gender: 'female', dob: '2005-01-01', acceptTerms: true };
    expect((await p.call('signup', { ...base, username: 'a b' }, NOW)).status).toBe(400);
    expect((await p.call('signup', { ...base, dob: '2012-01-01' }, NOW)).body.error).toMatch(/at least 16/);
    expect((await p.call('signup', { ...base, dob: '2009-06-01' }, NOW)).body.error).toMatch(/parent or guardian/);
    expect((await p.call('signup', { ...base, acceptTerms: false }, NOW)).status).toBe(400);
    expect((await p.call('signup', base, NOW)).status).toBe(200);
    expect((await player(db, '10.0.0.2').call('signup', { ...base, username: 'ADA_L', email: 'x@example.com' }, NOW)).body.error).toMatch(/already registered/);
  });

  it('needs a verified email before creating a character', async () => {
    const db = await testDb();
    const p = player(db);
    await p.call('signup', { username: 'kemi', email: 'kemi@example.com', password: 'campuslife1', gender: 'female', dob: '2004-01-01', acceptTerms: true }, NOW);
    const c = await p.call('createCharacter', { name: 'Kemi', avatar: AVATAR_F, departmentId: 'law', level: 100 }, NOW);
    expect(c.status).toBe(403);
    expect((await p.call('verify', { code: '000000' }, NOW)).body.error).toMatch(/isn't right/);
  });

  it('only offers levels that exist for the department', async () => {
    const db = await testDb();
    const p = player(db);
    const s = await p.call('signup', { username: 'femi', email: 'femi@example.com', password: 'campuslife1', gender: 'male', dob: '2004-01-01', acceptTerms: true }, NOW);
    await p.call('verify', { code: s.body.testCode }, NOW);
    expect((await p.call('createCharacter', { name: 'Femi', avatar: AVATAR_M, departmentId: 'csc', level: 600 }, NOW)).status).toBe(400);
    expect((await p.call('createCharacter', { name: 'Femi', avatar: AVATAR_M, departmentId: 'med', level: 600, studyHistory: 'strong' }, NOW)).status).toBe(200);
  });

  it('admits players into a hostel matching their gender and background, once', async () => {
    const db = await testDb();
    for (const [i, gender] of (['male', 'female', 'male', 'female'] as const).entries()) {
      for (const answers of [[0, 0, 0, 0, 0, 0, 1], [2, 2, 2, 2, 2, 2, 2]]) {
        const { p, state } = await onboard(db, { username: `p${i}_${answers[0]}`, gender, answers, ip: `10.1.${i}.${answers[0]}` });
        const c = state.character;
        const hostel = HOSTELS.find((h) => h.id === c.hostelId)!;
        expect(hostel.gender).toBe(gender);
        expect(c.placeId).toBe(hostel.place);
        if (c.background === 'lapo') { expect(c.roomTypeId).toBe('p4'); expect(c.balance).toBe(15000); expect(c.loanRemaining).toBe(50000); }
        if (c.background === 'nepo') { expect(['sd2', 'en1']).toContain(c.roomTypeId); expect(c.balance).toBe(150000); }
        // The background can't be re-rolled.
        expect((await p.call('quiz', { surprise: true }, NOW)).status).toBe(409);
      }
    }
  });
});

describe('playing', () => {
  it('travels, buys food and pays only once with a balance that never goes negative', async () => {
    const db = await testDb();
    const { p, state } = await onboard(db, { username: 'bayo', gender: 'male', answers: [2, 2, 2, 2, 2, 2, 4] });
    const start = state.character.balance;
    const t = await p.call('travel', { to: 'caf1' }, NOW);
    expect(t.status).toBe(200);
    expect(t.body.character.travelTo).toBe('caf1');
    expect((await p.call('buy', { itemId: 'jollof' }, later(0.1))).status).toBe(400); // still walking
    const arrived = await p.call('me', {}, later(2));
    expect(arrived.body.character.placeId).toBe('caf1');
    const bought = await p.call('buy', { itemId: 'jollof' }, later(2));
    expect(bought.status).toBe(200);
    expect(bought.body.character.balance).toBe(start - 2200);
    expect((await p.call('buy', { itemId: 'jollof' }, later(2.05))).body.error).toMatch(/busy/);
    const fed = await p.call('me', {}, later(3));
    expect(fed.body.character.action).toBeNull();
    expect(fed.body.character.needs.hunger).toBeGreaterThan(state.character.needs.hunger);
    // Spend everything, then try to overspend.
    let s = fed.body;
    let guard = 0;
    while (s.character.balance >= 2200 && guard++ < 50) {
      const t0 = later(4 + guard);
      const r = await p.call('buy', { itemId: 'jollof' }, t0);
      s = (await p.call('me', {}, later(0.5, t0))).body;
      expect(r.status).toBe(200);
    }
    const broke = await p.call('buy', { itemId: 'jollof' }, later(100));
    expect(broke.body.error).toMatch(/enough money/);
    expect(s.character.balance).toBeGreaterThanOrEqual(0);
  });

  it('only allows class at your college during lecture hours, and sleeping in your own hostel', async () => {
    const db = await testDb();
    const { p, state } = await onboard(db, { username: 'zainab', gender: 'female' });
    expect((await p.call('act', { actionId: 'class' }, NOW)).body.error).toMatch(/college/);
    expect((await p.call('sleep', {}, NOW)).status).toBe(200);
    expect((await p.call('travel', { to: 'col-sci' }, later(1))).body.error).toMatch(/asleep/);
    const awake = await p.call('wake', {}, later(60 * 6));
    expect(awake.body.character.needs.energy).toBeGreaterThan(state.character.needs.energy);
    await p.call('travel', { to: 'col-sci' }, later(60 * 6));
    expect((await p.call('act', { actionId: 'class' }, later(60 * 6 + 2))).status).toBe(200);
    const sunday = new Date('2026-12-27T11:00:00Z');
    const r = await p.call('act', { actionId: 'class' }, sunday);
    expect(r.body.error).toMatch(/Lectures run/);
    expect(PLACE_BY_ID['col-sci']).toBeTruthy();
  });

  it('pays the weekly allowance once per week and starts LAPO loan repayments in week 3', async () => {
    const db = await testDb();
    const { p, state } = await onboard(db, { username: 'chidi', gender: 'male', answers: [2, 2, 2, 2, 2, 2, 4] });
    expect(state.character.background).toBe('lapo');
    const week2 = new Date('2026-12-28T07:00:00Z');
    const r1 = await runWeekly(db, week2);
    const r2 = await runWeekly(db, week2); // second run the same week pays nothing
    expect(r1.allowances).toBe(1);
    expect(r2.allowances).toBe(0);
    let me = (await p.call('me', {}, week2)).body.character;
    expect(me.balance).toBe(15000 + 12000);
    expect(me.loanRemaining).toBe(50000);
    const week3 = new Date('2027-01-04T07:00:00Z');
    const r3 = await runWeekly(db, week3);
    expect(r3.repayments).toBe(1);
    expect((await p.call('me', {}, week3)).status).toBe(401); // sessions last 7 days
    await p.call('login', { login: 'chidi', password: 'campuslife1' }, week3);
    me = (await p.call('me', {}, week3)).body.character;
    expect(me.balance).toBe(15000 + 12000 + 12000 - 5000);
    expect(me.loanRemaining).toBe(45000);
  });

  it('exports data and deletes the account, freeing the bed', async () => {
    const db = await testDb();
    const { p, state } = await onboard(db, { username: 'ife', gender: 'female' });
    const before = await db.query<{ beds_taken: number }>('SELECT beds_taken FROM hostel_rooms WHERE hostel_id = $1 AND room_type_id = $2', [state.character.hostelId, state.character.roomTypeId]);
    const exp = await p.call('exportData', {}, NOW);
    expect(exp.body.account.password_hash).toBeUndefined();
    expect(exp.body.ledger.length).toBeGreaterThan(0);
    expect((await p.call('deleteAccount', { password: 'wrong' }, NOW)).status).toBe(401);
    expect((await p.call('deleteAccount', { password: 'campuslife1' }, NOW)).status).toBe(200);
    const after = await db.query<{ beds_taken: number }>('SELECT beds_taken FROM hostel_rooms WHERE hostel_id = $1 AND room_type_id = $2', [state.character.hostelId, state.character.roomTypeId]);
    expect(after[0].beds_taken).toBe(before[0].beds_taken - 1);
    expect((await p.call('me', {}, NOW)).status).toBe(401);
  });

  it('rate-limits repeated failed logins', async () => {
    const db = await testDb();
    await onboard(db, { username: 'segun', gender: 'male' });
    const p = player(db, '10.9.9.9');
    let last: any;
    for (let i = 0; i < 11; i++) last = await p.call('login', { login: 'segun', password: 'nope' }, NOW);
    expect(last.status).toBe(429);
  });
});

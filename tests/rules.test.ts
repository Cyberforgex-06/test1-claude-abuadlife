import { describe, expect, it } from 'vitest';
import { START_NEEDS } from '../shared/data';
import { advanceNeeds, ageOn, isLectureHours, levelsFor, scoreQuiz, travelSeconds, wat, weekKey, weekNumber } from '../shared/rules';

describe('rules', () => {
  it('uses West Africa Time', () => {
    const t = wat(new Date('2026-12-24T07:30:00Z'));
    expect(t.hour).toBe(8);
    expect(isLectureHours(new Date('2026-12-24T07:30:00Z'))).toBe(true); // Thursday 08:30 WAT
    expect(isLectureHours(new Date('2026-12-26T10:00:00Z'))).toBe(false); // Saturday
    expect(isLectureHours(new Date('2026-12-24T16:30:00Z'))).toBe(false); // 17:30 WAT
  });

  it('groups weeks from Monday 00:00 WAT', () => {
    expect(weekKey(new Date('2026-12-20T22:59:00Z'))).toBe('2026-12-14'); // Sunday 23:59 WAT
    expect(weekKey(new Date('2026-12-20T23:00:00Z'))).toBe('2026-12-21'); // Monday 00:00 WAT
    expect(weekNumber(new Date('2026-12-24T10:00:00Z'), new Date('2027-01-05T10:00:00Z'))).toBe(3);
  });

  it('calculates age and department levels', () => {
    expect(ageOn('2008-12-25', new Date('2026-12-24T12:00:00Z'))).toBe(17);
    expect(ageOn('2008-12-24', new Date('2026-12-24T12:00:00Z'))).toBe(18);
    expect(levelsFor('med')).toEqual([100, 200, 300, 400, 500, 600]);
    expect(levelsFor('csc')).toEqual([100, 200, 300, 400]);
  });

  it('decays needs gently while away and restores energy during sleep', () => {
    const t0 = new Date('2026-12-24T08:00:00Z');
    const twoH = advanceNeeds(START_NEEDS, t0, new Date(t0.getTime() + 2 * 3600e3), 'awake');
    expect(twoH.hunger).toBeCloseTo(80 - 28);
    const day = advanceNeeds(START_NEEDS, t0, new Date(t0.getTime() + 24 * 3600e3), 'awake');
    expect(day.hunger).toBeGreaterThanOrEqual(0);
    expect(day.energy).toBeGreaterThan(0);
    const slept = advanceNeeds({ ...START_NEEDS, energy: 10 }, t0, new Date(t0.getTime() + 7 * 3600e3), 'sleeping', 1.3);
    expect(slept.energy).toBe(100);
  });

  it('keeps trips short', () => {
    expect(travelSeconds('ptcf', 'ict')).toBeGreaterThanOrEqual(5);
    expect(travelSeconds('gate', 'medcaf')).toBe(60);
  });

  it('spreads backgrounds roughly 25 / 50 / 25 for random answers', () => {
    let seed = 7;
    const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const counts = { nepo: 0, middle: 0, lapo: 0 };
    for (let i = 0; i < 20000; i++) {
      const answers = Array.from({ length: 6 }, () => Math.floor(rand() * 3)).concat(0);
      counts[scoreQuiz(answers, rand)]++;
    }
    const pct = (n: number) => n / 200;
    console.log('background split %', { nepo: pct(counts.nepo), middle: pct(counts.middle), lapo: pct(counts.lapo) });
    expect(pct(counts.nepo)).toBeGreaterThan(18);
    expect(pct(counts.nepo)).toBeLessThan(32);
    expect(pct(counts.lapo)).toBeGreaterThan(18);
    expect(pct(counts.lapo)).toBeLessThan(32);
  });
});

import { BEDS_PER_ROOM_TYPE, HOSTELS, ROOM_TYPES } from '../shared/data';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** Idempotent seed statements: safe to run on every deploy. Bed counts already taken are kept. */
export function seedStatements(): string[] {
  const out: string[] = [];
  for (const r of ROOM_TYPES) {
    out.push(
      `INSERT INTO room_types (id, name, occupants, fee, bathroom, tier, comfort, enabled) VALUES (${q(r.id)}, ${q(r.name)}, ${r.occupants}, ${r.fee}, ${q(r.bathroom)}, ${q(r.tier)}, ${r.comfort}, ${r.enabled}) ` +
        `ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, occupants = EXCLUDED.occupants, fee = EXCLUDED.fee, bathroom = EXCLUDED.bathroom, tier = EXCLUDED.tier, comfort = EXCLUDED.comfort, enabled = EXCLUDED.enabled`,
    );
  }
  for (const h of HOSTELS) {
    out.push(
      `INSERT INTO hostels (id, name, gender, place_id, provisional) VALUES (${q(h.id)}, ${q(h.name)}, ${q(h.gender)}, ${q(h.place)}, ${Boolean(h.provisional)}) ` +
        `ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, gender = EXCLUDED.gender, place_id = EXCLUDED.place_id, provisional = EXCLUDED.provisional`,
    );
    for (const r of h.rooms) {
      out.push(
        `INSERT INTO hostel_rooms (hostel_id, room_type_id, beds_total) VALUES (${q(h.id)}, ${q(r)}, ${BEDS_PER_ROOM_TYPE}) ON CONFLICT (hostel_id, room_type_id) DO NOTHING`,
      );
    }
  }
  return out;
}

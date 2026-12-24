// Client for /api/rpc. All game changes go through the server.
export interface GameState {
  serverNow: number;
  testMode: boolean;
  user: { username: string; email: string; gender: 'male' | 'female'; age: number; adult: boolean; verified: boolean; role: string };
  character: null | {
    name: string; avatar: any; departmentId: string; level: number; cgpa: number | null; background: 'nepo' | 'middle' | 'lapo' | null;
    trait: string | null; hostelId: string | null; roomTypeId: string | null; balance: number; loanRemaining: number; xp: number;
    needs: Record<string, number>; needsAt: number; status: 'awake' | 'sleeping'; placeId: string | null; travelTo: string | null;
    arriveAt: number | null; action: null | { id: string; place: string; endsAt: number; payload: any }; admittedAt: number | null;
  };
  ledger: Array<{ amount: string | number; kind: string; note: string; balance_after: string | number; created_at: string }>;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function rpc<T = any>(action: string, payload: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/rpc', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Abuad-Life': '1' },
      body: JSON.stringify({ action, payload }),
    });
  } catch {
    throw new ApiError("Can't reach the campus. Check your connection.", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? 'Something went wrong', res.status);
  return body as T;
}

-- ABUAD LIFE – migration 001: accounts, characters, housing, wallet ledger.
CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('male', 'female')),
  dob date NOT NULL,
  guardian_consent_at timestamptz,
  terms_accepted_at timestamptz NOT NULL,
  email_verified_at timestamptz,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'moderator', 'admin', 'owner')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
  signup_ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS verification_codes (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS rate_events (
  key text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_events_key_at ON rate_events (key, at);

CREATE TABLE IF NOT EXISTS hostels (
  id text PRIMARY KEY,
  name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('male', 'female')),
  place_id text NOT NULL,
  provisional boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS room_types (
  id text PRIMARY KEY,
  name text NOT NULL,
  occupants int NOT NULL,
  fee bigint NOT NULL,
  bathroom text NOT NULL,
  tier text NOT NULL,
  comfort numeric NOT NULL,
  enabled boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS hostel_rooms (
  hostel_id text NOT NULL REFERENCES hostels(id),
  room_type_id text NOT NULL REFERENCES room_types(id),
  beds_total int NOT NULL,
  beds_taken int NOT NULL DEFAULT 0,
  PRIMARY KEY (hostel_id, room_type_id),
  CHECK (beds_taken >= 0 AND beds_taken <= beds_total)
);

CREATE TABLE IF NOT EXISTS characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  avatar jsonb NOT NULL,
  department_id text NOT NULL,
  level int NOT NULL,
  study_history text,
  cgpa numeric(3,2),
  background text CHECK (background IN ('nepo', 'middle', 'lapo')),
  trait text,
  quiz_answers jsonb,
  hostel_id text REFERENCES hostels(id),
  room_type_id text REFERENCES room_types(id),
  balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  loan_remaining bigint NOT NULL DEFAULT 0 CHECK (loan_remaining >= 0),
  xp_academic int NOT NULL DEFAULT 0,
  needs jsonb NOT NULL,
  needs_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'awake' CHECK (status IN ('awake', 'sleeping')),
  place_id text,
  travel_to text,
  arrive_at timestamptz,
  action_id text,
  action_place text,
  action_ends_at timestamptz,
  action_payload jsonb,
  admitted_at timestamptz,
  version int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ledger (
  id bigserial PRIMARY KEY,
  character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  amount bigint NOT NULL,
  kind text NOT NULL,
  note text NOT NULL,
  period text,
  balance_after bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_character_time ON ledger (character_id, created_at DESC);
-- Weekly payments (allowance, loan repayment) can only happen once per character per week.
CREATE UNIQUE INDEX IF NOT EXISTS ledger_once_per_period ON ledger (character_id, kind, period) WHERE period IS NOT NULL;

CREATE TABLE IF NOT EXISTS job_runs (
  job text NOT NULL,
  period text NOT NULL,
  ran_at timestamptz NOT NULL DEFAULT now(),
  paid int NOT NULL DEFAULT 0,
  PRIMARY KEY (job, period)
);

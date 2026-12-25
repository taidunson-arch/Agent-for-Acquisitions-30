CREATE TABLE IF NOT EXISTS analyst_notes (
 id text PRIMARY KEY, firm text NOT NULL, deal_id text NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
 mode text NOT NULL, focus text NOT NULL, revision text NOT NULL, report jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analyst_by_deal ON analyst_notes(firm,deal_id,at);
CREATE TABLE IF NOT EXISTS ai_reservations (
 id text PRIMARY KEY, firm text NOT NULL, actor text NOT NULL, kind text NOT NULL, job text, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_expiry ON ai_reservations(firm,kind,expires);

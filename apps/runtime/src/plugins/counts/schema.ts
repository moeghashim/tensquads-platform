// Shared Postgres schema for companies, owners and event counts (EVD-4, decision 13).
// Holds opaque IDs and numbers only. No column holds request text or bot saved steps.

export const SHARED_COUNTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS companies (
	company_id TEXT PRIMARY KEY,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owners (
	owner_id TEXT PRIMARY KEY,
	company_id TEXT NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_counts (
	company_id TEXT NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
	event_type TEXT NOT NULL CHECK (event_type IN ('request', 'work_order', 'waiting_request', 'failed_run')),
	count BIGINT NOT NULL DEFAULT 0 CHECK (count >= 0),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	PRIMARY KEY (company_id, event_type)
);
`;

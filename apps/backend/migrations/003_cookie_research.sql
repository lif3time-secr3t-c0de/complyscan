-- SOURCE_CODE/apps/backend/migrations/003_cookie_research.sql
-- Stores research snapshots for unknown cookies.
-- Safe to run multiple times.

CREATE TABLE IF NOT EXISTS cookie_research (
  id SERIAL PRIMARY KEY,
  cookie_name VARCHAR(255) NOT NULL,
  findings JSONB NOT NULL,
  researched_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cookie_research_name ON cookie_research(cookie_name);
CREATE INDEX IF NOT EXISTS idx_cookie_research_at ON cookie_research(researched_at DESC);

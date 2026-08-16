-- SOURCE_CODE/apps/backend/migrations/002_cookie_database.sql
-- Cookie database schema for large-scale harvested + verified signatures.
-- Safe to run multiple times.

-- Main cookie table
CREATE TABLE IF NOT EXISTS cookie_signatures (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) UNIQUE NOT NULL,
  company VARCHAR(255),
  category VARCHAR(100),
  description TEXT,
  gdpr_articles TEXT[],
  ccpa_relevant BOOLEAN DEFAULT false,
  risk_level VARCHAR(50), -- 'low', 'medium', 'high', 'critical'
  pattern VARCHAR(500), -- regex pattern if applicable
  verification_status VARCHAR(50) DEFAULT 'unverified', -- 'raw', 'verified', 'researching'
  verification_source TEXT,
  first_seen TIMESTAMP,
  last_verified TIMESTAMP,
  times_seen INT DEFAULT 1,
  confidence INT DEFAULT 0 -- 0-100
);

-- Cookie sightings (raw harvest data)
CREATE TABLE IF NOT EXISTS cookie_sightings (
  id SERIAL PRIMARY KEY,
  cookie_name VARCHAR(255) NOT NULL,
  domain VARCHAR(255),
  website_url VARCHAR(500),
  harvest_date TIMESTAMP DEFAULT NOW(),
  needs_research BOOLEAN DEFAULT true
);

-- Companies we've identified
CREATE TABLE IF NOT EXISTS cookie_companies (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) UNIQUE,
  website VARCHAR(500),
  privacy_policy_url VARCHAR(500),
  description TEXT,
  risk_profile VARCHAR(50)
);

-- Known patterns for cookie families
CREATE TABLE IF NOT EXISTS cookie_patterns (
  id SERIAL PRIMARY KEY,
  pattern VARCHAR(500) NOT NULL,
  company VARCHAR(255),
  category VARCHAR(100),
  description TEXT,
  examples TEXT[],
  confidence INT DEFAULT 70
);

-- Indexes for scale and query speed
CREATE INDEX IF NOT EXISTS idx_cookie_signatures_company ON cookie_signatures(company);
CREATE INDEX IF NOT EXISTS idx_cookie_signatures_category ON cookie_signatures(category);
CREATE INDEX IF NOT EXISTS idx_cookie_signatures_risk ON cookie_signatures(risk_level);
CREATE INDEX IF NOT EXISTS idx_cookie_signatures_status ON cookie_signatures(verification_status);
CREATE INDEX IF NOT EXISTS idx_cookie_signatures_seen ON cookie_signatures(times_seen DESC);

CREATE INDEX IF NOT EXISTS idx_cookie_sightings_name ON cookie_sightings(cookie_name);
CREATE INDEX IF NOT EXISTS idx_cookie_sightings_domain ON cookie_sightings(domain);
CREATE INDEX IF NOT EXISTS idx_cookie_sightings_harvest_date ON cookie_sightings(harvest_date DESC);
CREATE INDEX IF NOT EXISTS idx_cookie_sightings_research ON cookie_sightings(needs_research);

CREATE INDEX IF NOT EXISTS idx_cookie_companies_name ON cookie_companies(name);
CREATE INDEX IF NOT EXISTS idx_cookie_companies_risk ON cookie_companies(risk_profile);

CREATE INDEX IF NOT EXISTS idx_cookie_patterns_company ON cookie_patterns(company);
CREATE INDEX IF NOT EXISTS idx_cookie_patterns_category ON cookie_patterns(category);

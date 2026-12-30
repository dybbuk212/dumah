ALTER TABLE domains ADD COLUMN dns_records TEXT NOT NULL DEFAULT '[]';
ALTER TABLE domains ADD COLUMN provider_ref TEXT;
ALTER TABLE domains ADD COLUMN last_verified_at TEXT;

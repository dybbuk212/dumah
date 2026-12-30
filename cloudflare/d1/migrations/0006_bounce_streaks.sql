ALTER TABLE contacts ADD COLUMN soft_bounce_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE contacts ADD COLUMN last_soft_bounce_at TEXT;

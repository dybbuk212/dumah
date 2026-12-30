ALTER TABLE campaigns ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE campaigns ADD COLUMN from_name TEXT;
ALTER TABLE campaigns ADD COLUMN reply_to TEXT;
ALTER TABLE campaigns ADD COLUMN tracking TEXT NOT NULL DEFAULT 'project';

CREATE TABLE email_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  campaign_id INTEGER NOT NULL,
  contact_id INTEGER NOT NULL,
  message_id TEXT,
  url TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_email_events_campaign ON email_events(campaign_id, contact_id, event_type);

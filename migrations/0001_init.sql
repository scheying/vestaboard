-- Birthdays. Stored as month/day so a single row recurs every year;
-- birth_year is optional and only used to render an age.
CREATE TABLE IF NOT EXISTS birthdays (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  month      INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  day        INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  birth_year INTEGER,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_birthdays_md ON birthdays(month, day);

-- Manual messages composed in the PWA. status: 'pending' | 'sent' | 'failed'.
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  text       TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'pending',
  error      TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  sent_at    TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status, id);

-- Idempotency guard. Cron delivery is at-least-once, so a duplicate
-- invocation must not push the same scheduled message twice. The UNIQUE
-- constraint on (kind, slot) is what actually enforces this.
CREATE TABLE IF NOT EXISTS push_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL,
  slot       TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (kind, slot)
);

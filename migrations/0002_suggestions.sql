-- Public workout suggestions ("train with me"): visitors propose a workout + a time window, the owner accepts or declines
CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  workout TEXT NOT NULL,
  date TEXT NOT NULL,
  time_from TEXT,
  time_to TEXT,
  note TEXT,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  ip TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_suggestions_date ON suggestions(date, status);

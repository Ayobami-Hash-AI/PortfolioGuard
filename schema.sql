CREATE TABLE visits (sid TEXT PRIMARY KEY, started INTEGER NOT NULL, source TEXT, country TEXT, device TEXT, browser TEXT, os TEXT, is_returning INTEGER, seconds INTEGER DEFAULT 0, sections TEXT DEFAULT '[]', clicks TEXT DEFAULT '[]', alert TEXT DEFAULT 'off');
--> statement-breakpoint
CREATE INDEX visits_started ON visits(started);
--> statement-breakpoint
CREATE TABLE mail_config (id INTEGER PRIMARY KEY, sealed TEXT NOT NULL);

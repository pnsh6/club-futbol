ALTER TABLE players ADD COLUMN search_text TEXT NOT NULL DEFAULT '';
CREATE INDEX players_status ON players(status);

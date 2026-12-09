-- Módulo Deportivo: partidos, convocatoria/asistencia y fotos de planilla.
CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  match_date TEXT NOT NULL,
  rival TEXT NOT NULL,
  presentation_time TEXT,
  kickoff_time TEXT,
  field TEXT,
  phrase TEXT,
  goals_for INTEGER,
  goals_against INTEGER,
  played INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX matches_cat ON matches(category_id, season_id, match_date);

CREATE TABLE match_players (
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL CHECK (kind IN ('plantel','apoyo')),
  status TEXT NOT NULL DEFAULT 'por_confirmar' CHECK (status IN ('va','no_va','por_confirmar','trabajo')),
  note TEXT,
  attended INTEGER NOT NULL DEFAULT 0,
  goals INTEGER NOT NULL DEFAULT 0,
  yellow INTEGER NOT NULL DEFAULT 0,
  red INTEGER NOT NULL DEFAULT 0,
  red_games INTEGER,
  PRIMARY KEY (match_id, player_id)
);
CREATE INDEX match_players_player ON match_players(player_id);

CREATE TABLE match_photos (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  file_key TEXT NOT NULL,
  uploaded_at TEXT NOT NULL
);
CREATE INDEX match_photos_match ON match_photos(match_id);

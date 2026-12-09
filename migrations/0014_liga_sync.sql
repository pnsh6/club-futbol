-- Conexión con la liga: ajustes, partidos vinculados, nombres, goles/amarillas y castigos leídos.
CREATE TABLE league_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT 'Liga Norte de Fútbol',
  site_url TEXT NOT NULL DEFAULT 'https://liganorte.cl',
  auto_daily INTEGER NOT NULL DEFAULT 1,
  import_fixture INTEGER NOT NULL DEFAULT 1,
  import_results INTEGER NOT NULL DEFAULT 1,
  import_stats INTEGER NOT NULL DEFAULT 1,
  import_sanctions INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  last_ok INTEGER
);
INSERT INTO league_settings (id) VALUES (1);

-- Resultado de la última lectura por categoría.
CREATE TABLE league_runs (
  category_id TEXT PRIMARY KEY REFERENCES categories(id),
  ran_at TEXT NOT NULL,
  ok INTEGER NOT NULL,
  info TEXT NOT NULL
);

ALTER TABLE matches ADD COLUMN league_key TEXT;
CREATE UNIQUE INDEX matches_league_key ON matches(category_id, league_key) WHERE league_key IS NOT NULL;

-- Nombre con que la liga escribe a un jugador del club ("EDUARDO MANZO R").
CREATE TABLE league_names (
  category_id TEXT NOT NULL REFERENCES categories(id),
  league_name TEXT NOT NULL,
  player_id TEXT REFERENCES players(id),
  auto INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (category_id, league_name)
);

-- Goles y amarillas de nuestros jugadores según la liga (totales publicados).
CREATE TABLE league_player_stats (
  category_id TEXT NOT NULL REFERENCES categories(id),
  league_name TEXT NOT NULL,
  goals INTEGER NOT NULL DEFAULT 0,
  yellows INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (category_id, league_name)
);

-- Castigos (expulsados) de nuestros jugadores según la liga.
CREATE TABLE league_sanctions (
  category_id TEXT NOT NULL REFERENCES categories(id),
  league_name TEXT NOT NULL,
  games INTEGER NOT NULL,
  tr_round INTEGER NOT NULL DEFAULT 0,
  return_round INTEGER,
  state TEXT,
  reason TEXT,
  first_seen TEXT NOT NULL,
  PRIMARY KEY (category_id, league_name, tr_round)
);

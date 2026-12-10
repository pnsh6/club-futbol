-- Vista del entrenador: planificación de partidos, formaciones guardadas e historial de estado del jugador.
CREATE TABLE match_plans (
  match_id TEXT PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
  lines TEXT NOT NULL,
  slots TEXT NOT NULL,
  notes TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE formations (
  id TEXT PRIMARY KEY,
  lines TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE player_status_log (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  status TEXT NOT NULL,
  note TEXT,
  changed_on TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX player_status_log_player ON player_status_log(player_id, changed_on);

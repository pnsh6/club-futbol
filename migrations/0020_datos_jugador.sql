-- El jugador completa sus datos; el club confirma posición y fecha de ingreso.
-- joined_estimated = 1: la fecha de ingreso no es real (se creó a la persona desde una deuda, sin preguntarla).
ALTER TABLE club_periods ADD COLUMN joined_estimated INTEGER NOT NULL DEFAULT 0;
UPDATE club_periods SET joined_estimated = 1
WHERE left_on IS NULL AND player_id IN (
  SELECT p.id FROM players p JOIN old_debts d ON d.player_id = p.id
  WHERE ABS(julianday(d.created_at) - julianday(p.created_at)) < 1.0 / 1440
);

-- Lo que el jugador propone y el club todavía no revisa (una propuesta por jugador).
CREATE TABLE player_proposals (
  player_id TEXT PRIMARY KEY REFERENCES players(id),
  joined_year INTEGER,
  position TEXT,
  created_at TEXT NOT NULL
);

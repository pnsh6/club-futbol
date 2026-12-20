-- Qué categorías juegan cada temporada y en qué serie de la liga (una serie puede subir o bajar de un año a otro).
-- Las reglas de la categoría (edades, cupos) siguen en categories; categories.active, league_url y league_team quedan sin uso.
CREATE TABLE season_categories (
  season_id TEXT NOT NULL REFERENCES seasons(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  active INTEGER NOT NULL DEFAULT 1,
  league_url TEXT,
  league_team TEXT,
  PRIMARY KEY (season_id, category_id)
);
INSERT INTO season_categories (season_id, category_id, active, league_url, league_team)
  SELECT s.id, c.id, c.active, c.league_url, c.league_team FROM seasons s CROSS JOIN categories c;

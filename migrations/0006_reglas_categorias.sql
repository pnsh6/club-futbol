-- Reglas de la liga por categoría (por año de nacimiento). La temporada actual pasa a llamarse 2026.
ALTER TABLE categories ADD COLUMN min_age INTEGER;
ALTER TABLE categories ADD COLUMN max_age INTEGER;
ALTER TABLE categories ADD COLUMN exception_slots INTEGER NOT NULL DEFAULT 0;
ALTER TABLE categories ADD COLUMN seniority_slots INTEGER NOT NULL DEFAULT 0;
ALTER TABLE categories ADD COLUMN seniority_years INTEGER NOT NULL DEFAULT 3;
ALTER TABLE categories ADD COLUMN max_players INTEGER;
UPDATE categories SET min_age = 18, max_players = 30 WHERE id = 'cat-junior';
UPDATE categories SET min_age = 28, exception_slots = 3, seniority_slots = 1, max_players = 30 WHERE id = 'cat-senior';
UPDATE categories SET min_age = 35, exception_slots = 3, seniority_slots = 1, max_players = 30 WHERE id = 'cat-super-senior';
UPDATE categories SET min_age = 42, exception_slots = 3, seniority_slots = 1, max_players = 30 WHERE id = 'cat-dorados';
UPDATE categories SET min_age = 50, max_players = 30 WHERE id = 'cat-diamante';
UPDATE seasons SET name = '2026' WHERE id = 'season-2027';

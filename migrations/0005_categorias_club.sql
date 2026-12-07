-- Categorías reales de CD Águilas, en orden de edad. "Primera adulta" (semilla inicial) queda inactiva.
ALTER TABLE categories ADD COLUMN sort INTEGER NOT NULL DEFAULT 100;
INSERT OR IGNORE INTO categories (id, name, kind, sort) VALUES
  ('cat-formativo', 'Formativo', 'escuela', 1),
  ('cat-junior', 'Junior', 'serie', 2),
  ('cat-senior', 'Senior', 'adulta', 3),
  ('cat-super-senior', 'Súper Senior', 'adulta', 4),
  ('cat-dorados', 'Dorados', 'adulta', 5),
  ('cat-diamante', 'Diamante', 'adulta', 6);
UPDATE categories SET active = 0 WHERE id = 'cat-primera';

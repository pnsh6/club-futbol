-- Página de la serie en liganorte.cl y nombre del equipo allí, por categoría.
ALTER TABLE categories ADD COLUMN league_url TEXT;
ALTER TABLE categories ADD COLUMN league_team TEXT;
UPDATE categories SET league_url = 'https://liganorte.cl/homepage/super-sr-a/', league_team = 'AGUILAS SSR' WHERE id = 'cat-super-senior';

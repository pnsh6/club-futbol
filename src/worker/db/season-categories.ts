/** Categorías por temporada: cuáles juegan y en qué serie de la liga. */

export const CURRENT_SEASON = '(SELECT id FROM seasons WHERE is_current=1)';

/** Categorías con su estado en una temporada (la actual si no se indica). */
export async function categoriesForSeason(db: D1Database, seasonId?: string | null) {
  const season = seasonId ? '?' : CURRENT_SEASON;
  const stmt = db.prepare(`SELECT c.*, COALESCE(sc.active, 0) AS active, sc.league_url, sc.league_team FROM categories c
                           LEFT JOIN season_categories sc ON sc.category_id = c.id AND sc.season_id = ${season}
                           ORDER BY c.sort, c.name`);
  return (await (seasonId ? stmt.bind(seasonId) : stmt).all<any>()).results;
}

export async function resolveSeason(db: D1Database, seasonId?: string | null): Promise<string | null> {
  const r = seasonId
    ? await db.prepare('SELECT id FROM seasons WHERE id=?').bind(seasonId).first<{ id: string }>()
    : await db.prepare('SELECT id FROM seasons WHERE is_current=1').first<{ id: string }>();
  return r?.id ?? null;
}

/** Cambia si la categoría juega la temporada y/o su serie. Lo que no viene no se toca. */
export async function saveSeasonCategory(db: D1Database, seasonId: string, categoryId: string,
  b: { active?: boolean; leagueUrl?: string | null; leagueTeam?: string | null }) {
  await db.prepare('INSERT INTO season_categories (season_id, category_id, active) VALUES (?,?,0) ON CONFLICT DO NOTHING').bind(seasonId, categoryId).run();
  if (b.active !== undefined) {
    await db.prepare('UPDATE season_categories SET active=? WHERE season_id=? AND category_id=?').bind(b.active ? 1 : 0, seasonId, categoryId).run();
  }
  if (b.leagueUrl !== undefined || b.leagueTeam !== undefined) {
    await db.prepare('UPDATE season_categories SET league_url=?, league_team=? WHERE season_id=? AND category_id=?')
      .bind(b.leagueUrl ?? null, b.leagueTeam ?? null, seasonId, categoryId).run();
  }
}

/** Una temporada nueva parte con las mismas categorías y series que la actual. */
export async function copySeasonCategories(db: D1Database, fromSeasonId: string, toSeasonId: string) {
  await db.prepare(`INSERT INTO season_categories (season_id, category_id, active, league_url, league_team)
                    SELECT ?, category_id, active, league_url, league_team FROM season_categories WHERE season_id=?`).bind(toSeasonId, fromSeasonId).run();
}

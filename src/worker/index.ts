import { Hono } from 'hono';
import { accessAuth } from './auth';
import { ApiError } from './http';
import { catalog } from './routes/catalog';
import { players } from './routes/players';
import { enrollments } from './routes/enrollments';
import { files } from './routes/files';
import { importer } from './routes/import';
import { rosters } from './routes/rosters';
import { fees } from './routes/fees';
import { caja } from './routes/caja';
import { matches } from './routes/matches';
import { league } from './routes/league';
import { coach } from './routes/coach';
import { getLeagueSettings, syncLeague } from './league-sync';
import { todayInChile } from '../shared/dates';

export type Env = {
  DB: D1Database;
  /** Opcional hasta activar R2 en la cuenta. */
  FILES?: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** '1' = modo prueba sin login (temporal). */
  OPEN_ACCESS?: string;
  DEV_AUTH_BYPASS?: string;
};
export type AppEnv = { Bindings: Env; Variables: { userEmail: string; today: string } };

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.code, field: err.field, ...err.extra }, err.status as 400);
  console.error(err);
  return c.json({ error: 'error_interno' }, 500);
});

app.use('/api/*', accessAuth());
app.route('/api', catalog);
app.route('/api', players);
app.route('/api', enrollments);
app.route('/api', files);
app.route('/api', rosters);
app.route('/api', importer);
app.route('/api', fees);
app.route('/api', caja);
app.route('/api', matches);
app.route('/api', league);
app.route('/api', coach);
app.all('/api/*', (c) => c.json({ error: 'no_encontrado' }, 404));

/** Lectura diaria de la liga (Cron Trigger), si está activada en Deportivo > Configuración. */
async function scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
  ctx.waitUntil((async () => {
    const s = await getLeagueSettings(env.DB);
    if (s.autoDaily) await syncLeague(env, todayInChile());
  })());
}

export default { fetch: app.fetch, scheduled };

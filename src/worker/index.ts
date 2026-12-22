import { Hono } from 'hono';
import { sessionAuth } from './auth';
import { guard } from './guard';
import { auth } from './routes/auth';
import { users } from './routes/users';
import type { Me } from '../shared/access';
import { ApiError } from './http';
import { catalog } from './routes/catalog';
import { players } from './routes/players';
import { self } from './routes/self';
import { enrollments } from './routes/enrollments';
import { files } from './routes/files';
import { importer } from './routes/import';
import { rosters } from './routes/rosters';
import { fees } from './routes/fees';
import { caja } from './routes/caja';
import { matches } from './routes/matches';
import { league } from './routes/league';
import { coach } from './routes/coach';
import { debts } from './routes/debts';
import { getLeagueSettings, syncLeague } from './league-sync';
import { todayInChile } from '../shared/dates';

export type Env = {
  DB: D1Database;
  /** Opcional hasta activar R2 en la cuenta. */
  FILES?: R2Bucket;
  ASSETS: Fetcher;
  DEV_AUTH_BYPASS?: string;
};
export type AppEnv = { Bindings: Env; Variables: { userEmail: string; today: string; user: Me; setup: boolean } };

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.code, field: err.field, ...err.extra }, err.status as 400);
  console.error(err);
  return c.json({ error: 'error_interno' }, 500);
});

app.use('/api/*', sessionAuth());
app.use('/api/*', guard());
app.route('/api', auth);
app.route('/api', users);
app.route('/api', catalog);
app.route('/api', players);
app.route('/api', self);
app.route('/api', enrollments);
app.route('/api', files);
app.route('/api', rosters);
app.route('/api', importer);
app.route('/api', fees);
app.route('/api', caja);
app.route('/api', debts);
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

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
app.all('/api/*', (c) => c.json({ error: 'no_encontrado' }, 404));

export default app;

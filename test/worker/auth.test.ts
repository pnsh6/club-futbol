import { Hono } from 'hono';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accessAuth, setJwksResolver } from '../../src/worker/auth';

const env = { ACCESS_TEAM_DOMAIN: 'club.cloudflareaccess.com', ACCESS_AUD: 'aud-ok' } as any;
let privateKey: CryptoKey;

const app = new Hono<any>();
app.use('/api/*', accessAuth());
app.get('/api/me', (c) => c.json({ email: c.var.userEmail }));

async function token(aud: string) {
  return new SignJWT({ email: 'encargado@club.cl' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer('https://club.cloudflareaccess.com')
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

beforeAll(async () => {
  const pair = await generateKeyPair('RS256', { extractable: true });
  privateKey = pair.privateKey as CryptoKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  setJwksResolver(() => createLocalJWKSet({ keys: [jwk] }));
});
afterAll(() => setJwksResolver(null));

describe('Cloudflare Access', () => {
  it('sin token → 401', async () => {
    const r = await app.request('/api/me', {}, env);
    expect(r.status).toBe(401);
  });
  it('token válido → 200 con correo', async () => {
    const r = await app.request('/api/me', { headers: { 'Cf-Access-Jwt-Assertion': await token('aud-ok') } }, env);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ email: 'encargado@club.cl' });
  });
  it('aud incorrecto → 401', async () => {
    const r = await app.request('/api/me', { headers: { 'Cf-Access-Jwt-Assertion': await token('otra') } }, env);
    expect(r.status).toBe(401);
  });
  it('bypass de desarrollo → 200', async () => {
    const r = await app.request('/api/me', {}, { ...env, DEV_AUTH_BYPASS: '1' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ email: 'dev@local' });
  });
  it('sin configuración de Access y sin bypass → 401', async () => {
    const r = await app.request('/api/me', {}, { ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '' });
    expect(r.status).toBe(401);
  });
});

describe('modo prueba sin login', () => {
  it('con OPEN_ACCESS=1 deja pasar sin token, pero no acepta X-Test-Today', async () => {
    const r = await app.request('/api/me', { headers: { 'X-Test-Today': '2000-01-01' } }, { OPEN_ACCESS: '1' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ email: 'sin-login' });
  });
  it('sin OPEN_ACCESS ni token sigue rechazando', async () => {
    const r = await app.request('/api/me', {}, env);
    expect(r.status).toBe(401);
  });
});

import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';

const base = {
  WEB_ORIGIN: 'http://localhost:3000',
  DATABASE_APP_URL: 'postgresql://a@localhost/x',
  DATABASE_PLATFORM_URL: 'postgresql://b@localhost/x',
};
const oidc = { OIDC_ISSUER: 'https://id.example', OIDC_CLIENT_ID: 'c', OIDC_CLIENT_SECRET: 's' };

describe('Konfiguration (fail closed)', () => {
  it('behandelt fehlendes NODE_ENV als Produktion und verbietet den Testmodus', () => {
    expect(() => loadConfig({ ...base, FLOWERA_DEV_AUTH: 'enabled' })).toThrow(ConfigError);
  });
  it('verbietet den Testmodus in Produktion auch mit OIDC', () => {
    expect(() =>
      loadConfig({ ...base, ...oidc, WEB_ORIGIN: 'https://app.example', NODE_ENV: 'production', FLOWERA_DEV_AUTH: 'enabled' }),
    ).toThrow(/nur mit NODE_ENV=development/);
  });
  it('verlangt Loopback für den Testmodus', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'development', FLOWERA_DEV_AUTH: 'enabled', API_HOST: '0.0.0.0' })).toThrow(/Loopback/);
  });
  it('verlangt OIDC und HTTPS in Produktion', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/OIDC/);
    expect(() => loadConfig({ ...base, ...oidc, NODE_ENV: 'production' })).toThrow(/HTTPS/);
    const config = loadConfig({ ...base, ...oidc, NODE_ENV: 'production', WEB_ORIGIN: 'https://app.example' });
    expect(config).toMatchObject({ devAuth: false, secureCookies: true });
  });
  it('verlangt eine vollständige OIDC Konfiguration', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'development', OIDC_ISSUER: 'https://id.example' })).toThrow(/gemeinsam/);
  });
  it('verlangt eine Anmeldemethode', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'development' })).toThrow(/Keine Anmeldemethode/);
  });
});

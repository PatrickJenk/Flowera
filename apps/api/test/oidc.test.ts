import http from 'node:http';
import net from 'node:net';
import type { INestApplication } from '@nestjs/common';
import Provider from 'oidc-provider';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USERS, ownerClient, resetDatabase, startApp } from './helpers.js';

/**
 * End-to-End Test des OIDC Authorization Code Flows (PKCE, state, nonce) gegen einen
 * echten, lokal gestarteten OpenID Provider (oidc-provider, nur Test).
 */
const ACCOUNTS: Record<string, { email: string; email_verified: boolean; xms_edov?: boolean }> = {
  'sub-studio': { email: USERS.studio, email_verified: true, xms_edov: true },
  // Entra ID Muster: email_verified fehlt bzw. false, Domain-Bestätigung über xms_edov
  'sub-marco': { email: USERS.energyMember, email_verified: false, xms_edov: true },
  'sub-anna': { email: USERS.energyAdmin, email_verified: true },
  'sub-lea': { email: USERS.energyViewer, email_verified: false },
  'sub-fremd': { email: 'fremd@unbekannt.example', email_verified: true },
};

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });

let app: INestApplication;
let strictApp: INestApplication;
let issuerServer: http.Server;
let webOrigin: string;
/** Zweite Instanz mit MFA-Pflicht für Plattform-Admins und Entra-ID-Claim für E-Mail-Bestätigung. */
let strictOrigin: string;

beforeAll(async () => {
  await resetDatabase();
  const [issuerPort, apiPort, strictPort] = [await freePort(), await freePort(), await freePort()];
  const issuer = `http://127.0.0.1:${issuerPort}`;
  webOrigin = `http://127.0.0.1:${apiPort}`;
  strictOrigin = `http://127.0.0.1:${strictPort}`;
  const provider = new Provider(issuer, {
    clients: [
      {
        client_id: 'flowera-test',
        client_secret: 'nur-fuer-tests',
        redirect_uris: [`${webOrigin}/api/v1/auth/oidc/callback`, `${strictOrigin}/api/v1/auth/oidc/callback`],
        response_types: ['code'],
        grant_types: ['authorization_code'],
      },
    ],
    claims: { openid: ['sub'], email: ['email', 'email_verified', 'xms_edov'] },
    cookies: { keys: ['nur-fuer-tests'] },
    findAccount: (_ctx, sub) => (ACCOUNTS[sub] ? { accountId: sub, claims: () => ({ sub, ...ACCOUNTS[sub] }) } : undefined),
  });
  issuerServer = http.createServer(provider.callback()).listen(issuerPort, '127.0.0.1');
  app = await startApp({
    WEB_ORIGIN: webOrigin,
    FLOWERA_DEV_AUTH: 'disabled',
    OIDC_ISSUER: issuer,
    OIDC_CLIENT_ID: 'flowera-test',
    OIDC_CLIENT_SECRET: 'nur-fuer-tests',
  });
  await app.listen(apiPort, '127.0.0.1');
  strictApp = await startApp({
    WEB_ORIGIN: strictOrigin,
    FLOWERA_DEV_AUTH: 'disabled',
    OIDC_ISSUER: issuer,
    OIDC_CLIENT_ID: 'flowera-test',
    OIDC_CLIENT_SECRET: 'nur-fuer-tests',
    OIDC_ADMIN_REQUIRED_AMR: 'mfa',
    OIDC_EMAIL_VERIFIED_CLAIM: 'xms_edov',
  });
  await strictApp.listen(strictPort, '127.0.0.1');
});

afterAll(async () => {
  await app?.close();
  await strictApp?.close();
  issuerServer?.close();
});

class Browser {
  private readonly jars = new Map<string, Map<string, string>>();

  async fetch(url: string, init: RequestInit = {}): Promise<Response> {
    const host = new URL(url).host;
    const jar = this.jars.get(host) ?? new Map<string, string>();
    this.jars.set(host, jar);
    const headers = new Headers(init.headers);
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(url, { ...init, headers, redirect: 'manual' });
    for (const cookie of res.headers.getSetCookie()) {
      const [pair = ''] = cookie.split(';');
      const index = pair.indexOf('=');
      const [name, value] = [pair.slice(0, index), pair.slice(index + 1)];
      if (value && !/expires=Thu, 01 Jan 1970/i.test(cookie)) jar.set(name, value);
      else jar.delete(name);
    }
    return res;
  }

  /** Meldet sich mit `sub` beim Provider an und liefert die finale Weiterleitung von Flowera. */
  async login(sub: string, origin = webOrigin): Promise<string> {
    let res = await this.fetch(`${origin}/api/v1/auth/oidc/login`);
    expect(res.status).toBe(302);
    for (let step = 0; step < 20; step++) {
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        const next = new URL(location, res.url).href;
        res = await this.fetch(next);
        if (next.startsWith(`${origin}/api/v1/auth/oidc/callback`)) return res.headers.get('location') ?? '';
        continue;
      }
      const html = await res.text();
      const action = /action="([^"]+)"/.exec(html)?.[1];
      if (!action) throw new Error(`Unerwartete Seite: ${res.status}`);
      const form = html.includes('name="login"')
        ? new URLSearchParams({ prompt: 'login', login: sub, password: 'beliebig' })
        : new URLSearchParams({ prompt: 'consent' });
      res = await this.fetch(new URL(action, res.url).href, {
        method: 'POST',
        body: form,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
      });
    }
    throw new Error('Zu viele Weiterleitungen');
  }
}

describe('OIDC Anmeldung', () => {
  it('meldet einen bekannten Benutzer mit bestätigter E-Mail an und verknüpft die Identität', async () => {
    const browser = new Browser();
    expect(await browser.login('sub-anna')).toBe(`${webOrigin}/`);
    const me = await browser.fetch(`${webOrigin}/api/v1/auth/me`);
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ email: USERS.energyAdmin });
    const prisma = ownerClient();
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.energyAdmin } });
    expect(user.oidcSubject).toBe('sub-anna');
    await prisma.$disconnect();
  });

  it('lehnt unbekannte Identitäten ab (keine Selbstregistrierung)', async () => {
    const browser = new Browser();
    expect(await browser.login('sub-fremd')).toBe(`${webOrigin}/login?fehler=unbekannt`);
    expect((await browser.fetch(`${webOrigin}/api/v1/auth/me`)).status).toBe(401);
  });

  it('verknüpft keine Konten über unbestätigte E-Mail-Adressen', async () => {
    const browser = new Browser();
    expect(await browser.login('sub-lea')).toBe(`${webOrigin}/login?fehler=unbekannt`);
  });

  it('verlangt MFA (amr) für Plattform-Administratoren, wenn konfiguriert', async () => {
    const studio = new Browser();
    // Der Testprovider liefert kein amr=mfa: Zugang zu Flowera Studio wird verweigert.
    expect(await studio.login('sub-studio', strictOrigin)).toBe(`${strictOrigin}/login?fehler=mfa`);
    expect((await studio.fetch(`${strictOrigin}/api/v1/auth/me`)).status).toBe(401);
    // Ohne Pflicht (Standard) ist die Anmeldung möglich
    expect(await new Browser().login('sub-studio')).toBe(`${webOrigin}/`);
    const prisma = ownerClient();
    const denied = await prisma.auditEvent.findFirst({
      where: { action: 'auth.login', result: 'denied', metadata: { path: ['reason'], equals: 'mfa' } },
    });
    expect(denied).not.toBeNull();
    await prisma.$disconnect();
  });

  it('verwendet den konfigurierten Claim für die E-Mail-Bestätigung (Entra ID: xms_edov)', async () => {
    // Standard-Claim email_verified=false: keine Verknüpfung
    expect(await new Browser().login('sub-marco')).toBe(`${webOrigin}/login?fehler=unbekannt`);
    // Mit OIDC_EMAIL_VERIFIED_CLAIM=xms_edov wird verknüpft (kein Plattform-Admin, daher ohne MFA-Pflicht)
    const browser = new Browser();
    expect(await browser.login('sub-marco', strictOrigin)).toBe(`${strictOrigin}/`);
    expect(await (await browser.fetch(`${strictOrigin}/api/v1/auth/me`)).json()).toMatchObject({ email: USERS.energyMember });
  });

  it('lehnt Callbacks ohne passenden Anmeldezustand ab', async () => {
    const browser = new Browser();
    const res = await browser.fetch(`${webOrigin}/api/v1/auth/oidc/callback?code=abc&state=xyz`);
    expect(res.headers.get('location')).toBe(`${webOrigin}/login?fehler=sitzung`);
  });

  it('leitet bei nicht erreichbarem Anbieter zur Anmeldung mit Hinweis statt Fehler 500', async () => {
    const closed = await freePort();
    const offline = await startApp({
      WEB_ORIGIN: 'http://localhost:3999',
      FLOWERA_DEV_AUTH: 'disabled',
      OIDC_ISSUER: `http://127.0.0.1:${closed}`,
      OIDC_CLIENT_ID: 'flowera-test',
      OIDC_CLIENT_SECRET: 'nur-fuer-tests',
    });
    try {
      const res = await request(offline.getHttpServer()).get('/api/v1/auth/oidc/login').expect(302);
      expect(res.headers.location).toBe('http://localhost:3999/login?fehler=nicht-erreichbar');
    } finally {
      await offline.close();
    }
  });

  it('bietet den lokalen Testmodus nicht an, wenn er deaktiviert ist', async () => {
    const browser = new Browser();
    const options = await (await browser.fetch(`${webOrigin}/api/v1/auth/options`)).json();
    expect(options).toEqual({ oidc: true, devLogin: null });
    const res = await browser.fetch(`${webOrigin}/api/v1/auth/dev-login`, {
      method: 'POST',
      headers: { origin: webOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: USERS.studio }),
    });
    expect(res.status).toBe(404);
  });
});

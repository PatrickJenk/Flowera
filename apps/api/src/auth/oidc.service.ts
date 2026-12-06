import { Inject, Injectable, Logger } from '@nestjs/common';
import * as oidc from 'openid-client';
import { APP_CONFIG, type AppConfig } from '../config.js';

export interface OidcIdentity {
  issuer: string;
  subject: string;
  email: string | null;
  emailVerified: boolean;
  /** Authentisierungsmethoden laut ID Token (z. B. `pwd`, `mfa`). */
  amr: string[];
}

export interface OidcLoginState {
  state: string;
  nonce: string;
  codeVerifier: string;
}

/** OpenID Connect Authorization Code Flow mit PKCE (openid-client). */
@Injectable()
export class OidcService {
  private readonly logger = new Logger('OIDC');
  private configPromise: Promise<oidc.Configuration> | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get enabled(): boolean {
    return this.config.oidc !== null;
  }

  get redirectUri(): string {
    return `${this.config.webOrigin}/api/v1/auth/oidc/callback`;
  }

  private async discovery(): Promise<oidc.Configuration> {
    const settings = this.config.oidc;
    if (!settings) throw new Error('OIDC nicht konfiguriert');
    this.configPromise ??= oidc
      .discovery(
        new URL(settings.issuer),
        settings.clientId,
        settings.clientSecret,
        undefined,
        // HTTP Issuer nur ausserhalb der Produktion (z. B. lokaler Test-Provider).
        this.config.env !== 'production' && settings.issuer.startsWith('http://') ? { execute: [oidc.allowInsecureRequests] } : undefined,
      )
      .catch((err: Error) => {
        this.configPromise = null;
        this.logger.error(`Discovery fehlgeschlagen: ${err.message}`);
        throw err;
      });
    return this.configPromise;
  }

  async startLogin(): Promise<{ url: string; state: OidcLoginState }> {
    const configuration = await this.discovery();
    const state: OidcLoginState = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: this.redirectUri,
      scope: 'openid email profile',
      code_challenge: await oidc.calculatePKCECodeChallenge(state.codeVerifier),
      code_challenge_method: 'S256',
      state: state.state,
      nonce: state.nonce,
    });
    return { url: url.href, state };
  }

  /** `callbackPath` ist der Pfad inkl. Query der Callback-Anfrage. */
  async finishLogin(callbackPath: string, state: OidcLoginState): Promise<OidcIdentity> {
    const configuration = await this.discovery();
    const currentUrl = new URL(callbackPath, this.config.webOrigin);
    const tokens = await oidc.authorizationCodeGrant(configuration, currentUrl, {
      pkceCodeVerifier: state.codeVerifier,
      expectedState: state.state,
      expectedNonce: state.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims) throw new Error('ID Token fehlt');
    let email: unknown = claims.email;
    const verifiedClaim = this.config.oidc!.emailVerifiedClaim;
    let emailVerified: unknown = claims[verifiedClaim];
    if (typeof email !== 'string') {
      // Viele Provider liefern E-Mail-Claims nur über den Userinfo-Endpunkt (an `sub` gebunden).
      const userInfo = await oidc.fetchUserInfo(configuration, tokens.access_token, claims.sub);
      email = userInfo.email;
      emailVerified = userInfo[verifiedClaim];
    }
    return {
      issuer: claims.iss,
      subject: claims.sub,
      email: typeof email === 'string' ? email.toLowerCase() : null,
      // Einige Provider liefern boolesche Claims als Text.
      emailVerified: emailVerified === true || emailVerified === 'true',
      amr: Array.isArray(claims.amr) ? claims.amr.filter((v): v is string => typeof v === 'string') : [],
    };
  }
}

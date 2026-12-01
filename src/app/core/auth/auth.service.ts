import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, finalize, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  AccountResponse,
  toAccountView,
  AuthSession,
  RefreshRequest,
  RoleAssignmentView,
  SignInError,
  SignInRequest,
  SignInResult,
  TokenResponse,
  UserRole,
} from './auth.models';

const STORAGE_KEY = environment.useMockApi ? 'spotgo.admin.mock.session' : 'spotgo.admin.session';
const sessionKey = environment.apiBaseUrl === '/api/v1'
  ? STORAGE_KEY
  : `${STORAGE_KEY}:${environment.apiBaseUrl}`;

/**
 * Authentication facade of the SuperAdmin Console.
 *
 * Every call goes through `HttpClient` and therefore through the REST paths
 * documented for the backend. With `environment.useMockApi = true` the
 * interceptor answers them from the seeded data; with `useMockApi = false` the
 * very same requests hit the real API. No caller has to change.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly sessionState = signal<AuthSession | null>(readStoredSession());
  private refreshInFlight: Observable<AuthSession | null> | null = null;

  /** Current session, `null` when signed out. */
  readonly session = this.sessionState.asReadonly();
  readonly isAuthenticated = computed(() => this.sessionState() !== null);
  readonly role = computed<UserRole | null>(() => this.sessionState()?.role ?? null);
  readonly email = computed<string | null>(() => this.sessionState()?.account.email ?? null);

  /**
   * Authenticates against `POST /authentication/sign-in` and loads the account
   * from `GET /accounts/me`, using `GET /accounts/me/role` as the authoritative
   * role source with the role echoed by sign-in as fallback.
   *
   * The console only admits `SUPER_ADMIN` accounts, so any other role resolves
   * as `FORBIDDEN` without persisting a session.
   */
  signIn(request: SignInRequest): Observable<SignInResult> {
    const email = request.email.trim();
    const password = request.password;

    if (!email || !password) {
      return of<SignInResult>({ ok: false, error: 'INVALID_INPUT' });
    }

    return this.http
      .post<TokenResponse>(`${environment.apiBaseUrl}/authentication/sign-in`, { email, password })
      .pipe(
        switchMap((tokens): Observable<SignInResult> => {
          if (!tokens.accessToken || !tokens.refreshToken) {
            return of<SignInResult>({ ok: false, error: 'NETWORK' });
          }
          return this.loadProfile(tokens);
        }),
        catchError((error: unknown) => of<SignInResult>({ ok: false, error: classify(error) })),
      );
  }

  /**
   * Renews the session through `POST /authentication/refresh`. Concurrent
   * callers share a single in-flight rotation so a burst of parallel 401s only
   * spends one refresh token.
   */
  refresh(): Observable<AuthSession | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const current = this.sessionState();
    if (!current) {
      return of(null);
    }

    const body: RefreshRequest = { refreshToken: current.refreshToken };

    this.refreshInFlight = this.http
      .post<TokenResponse>(`${environment.apiBaseUrl}/authentication/refresh`, body)
      .pipe(
        map((tokens): AuthSession | null => {
          if (!tokens.accessToken || !tokens.refreshToken) {
            return null;
          }
          const next: AuthSession = {
            ...current,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            refreshExpiresAt: tokens.refreshExpiresAt ?? current.refreshExpiresAt,
          };
          this.persist(next);
          return next;
        }),
        catchError(() => {
          this.clearSession();
          return of<AuthSession | null>(null);
        }),
        finalize(() => {
          this.refreshInFlight = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    return this.refreshInFlight;
  }

  /**
   * Revokes the session at `POST /authentication/sign-out` and always clears
   * the local session, even when the request fails, so the console never keeps
   * a token the user asked to drop.
   */
  signOut(): Observable<void> {
    const current = this.sessionState();
    if (!current) {
      return of(undefined);
    }

    return this.http.post<void>(`${environment.apiBaseUrl}/authentication/sign-out`, null).pipe(
      catchError(() => of(undefined)),
      map(() => undefined),
      finalize(() => this.clearSession()),
    );
  }

  /** Drops the local session without calling the backend. */
  clearSession(): void {
    this.sessionState.set(null);
    try {
      window.localStorage.removeItem(sessionKey);
    } catch {
      /* storage unavailable: the in-memory session is still cleared */
    }
  }

  private loadProfile(tokens: TokenResponse): Observable<SignInResult> {
    // The session is not persisted yet, so the interceptor cannot attach the
    // bearer for these two calls: the access token just issued is sent
    // explicitly, exactly as the response of sign-in provides it.
    const authHeader = { headers: { Authorization: `Bearer ${tokens.accessToken}` } };

    const profile$ = forkJoin({
      account: this.http.get<AccountResponse>(`${environment.apiBaseUrl}/accounts/me`, authHeader),
      assignment: this.http
        .get<RoleAssignmentView>(`${environment.apiBaseUrl}/accounts/me/role`, authHeader)
        .pipe(catchError(() => of<RoleAssignmentView | null>(null))),
    });

    return profile$.pipe(
      map(({ account, assignment }): SignInResult => {
        const role = assignment?.roleType ?? tokens.role;
        if (role !== 'SUPER_ADMIN') {
          return { ok: false, error: 'FORBIDDEN' };
        }

        const session: AuthSession = {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          refreshExpiresAt: tokens.refreshExpiresAt,
          role,
          account: toAccountView(account),
        };
        this.persist(session);
        return { ok: true, session };
      }),
      catchError(() => of<SignInResult>({ ok: false, error: 'NETWORK' })),
    );
  }

  private persist(session: AuthSession): void {
    this.sessionState.set(session);
    try {
      window.localStorage.setItem(sessionKey, JSON.stringify(session));
    } catch {
      /* storage unavailable: the session stays in memory for this tab only */
    }
  }
}

/** Maps an HTTP failure of the sign-in call to a form error. */
function classify(error: unknown): SignInError {
  if (!(error instanceof HttpErrorResponse)) {
    return 'NETWORK';
  }
  switch (error.status) {
    case 400:
      return 'INVALID_INPUT';
    case 401:
      return 'INVALID_CREDENTIALS';
    case 403:
      return 'FORBIDDEN';
    default:
      return 'NETWORK';
  }
}

/** Reads the persisted session, ignoring anything that is not well formed. */
function readStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(sessionKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.accessToken !== 'string' ||
      typeof parsed.refreshToken !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.account?.email !== 'string'
    ) {
      return null;
    }
    return parsed as AuthSession;
  } catch {
    return null;
  }
}

import { HttpEvent, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { MOCK_ROUTES } from '../api/mock-api.interceptor';
import { recordAudit } from '../accounts/audit.store';
import { AccountView, RoleAssignmentView, TokenResponse, UserRole } from './auth.models';

/** Access token lifetime of the documented contract (15 minutes). */
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/** Refresh token lifetime of the documented contract (7 days). */
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** One seeded account: the REST `Account` plus what only IAM knows about it. */
export interface SeededAccount {
  readonly account: AccountView;
  readonly role: UserRole;
  /** Required for `PARKING_ADMIN`, `null` for platform roles. */
  readonly tenantId: string | null;
  /** Cleartext on purpose: this file only exists to emulate the backend. */
  readonly password: string;
}

/**
 * Accounts provisioned for the seeded environment. This is the single source of
 * truth of the mock: the account administration module (`accounts.mock.ts`)
 * reads and updates this very array, so a status or role change made from the
 * console is what the sign-in / refresh / `me` mocks see afterwards.
 *
 * The array is mutable on purpose; entries themselves are immutable and get
 * replaced by index.
 */
export const SEED_ACCOUNTS: SeededAccount[] = [
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000001',
      email: 'superadmin@spotgo.pe',
      status: 'ACTIVE',
      createdAt: '2026-01-12T09:15:00.000Z',
      updatedAt: '2026-06-02T14:30:00.000Z',
    },
    role: 'SUPER_ADMIN',
    tenantId: null,
    password: 'SpotGo2026!',
  },
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000002',
      email: 'ops.admin@spotgo.pe',
      status: 'ACTIVE',
      createdAt: '2026-02-03T11:40:00.000Z',
      updatedAt: '2026-05-18T08:05:00.000Z',
    },
    role: 'SUPER_ADMIN',
    tenantId: null,
    password: 'SpotGo2026!',
  },
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000011',
      email: 'ana.parking@spotgo.pe',
      status: 'ACTIVE',
      createdAt: '2026-03-04T16:20:00.000Z',
      updatedAt: '2026-06-10T10:12:00.000Z',
    },
    role: 'PARKING_ADMIN',
    tenantId: '00000000-0000-4000-8000-000000000101',
    password: 'Parking2026!',
  },
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000012',
      email: 'carlos.parking@spotgo.pe',
      status: 'PENDING',
      createdAt: '2026-06-14T13:05:00.000Z',
      updatedAt: '2026-06-14T13:05:00.000Z',
    },
    role: 'PARKING_ADMIN',
    tenantId: '00000000-0000-4000-8000-000000000102',
    password: 'Parking2026!',
  },
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000021',
      email: 'juan.driver@spotgo.pe',
      status: 'ACTIVE',
      createdAt: '2026-04-21T18:45:00.000Z',
      updatedAt: '2026-06-01T19:22:00.000Z',
    },
    role: 'DRIVER',
    tenantId: null,
    password: 'Driver2026!',
  },
  {
    account: {
      accountId: '00000000-0000-4000-8000-000000000022',
      email: 'maria.driver@spotgo.pe',
      status: 'SUSPENDED',
      createdAt: '2026-04-25T12:00:00.000Z',
      updatedAt: '2026-06-05T07:30:00.000Z',
    },
    role: 'DRIVER',
    tenantId: null,
    password: 'Driver2026!',
  },
];

interface JwtPayload {
  readonly sub: string;
  readonly role: UserRole;
  readonly exp: number;
}

let registered = false;

/**
 * Registers the IAM routes of the documented REST contract into the mock API
 * registry. Idempotent, so it is safe to call from `app.config.ts`.
 */
export function registerAuthMocks(): void {
  if (!environment.useMockApi || registered) {
    return;
  }
  registered = true;

  MOCK_ROUTES.push(
    {
      method: 'POST',
      pattern: /\/authentication\/sign-in$/,
      handle: (request) => signIn(request),
    },
    {
      method: 'POST',
      pattern: /\/authentication\/refresh$/,
      handle: (request) => refresh(request),
    },
    {
      method: 'POST',
      pattern: /\/authentication\/sign-out$/,
      handle: (request) => signOut(request),
    },
    {
      method: 'GET',
      pattern: /\/accounts\/me\/role$/,
      handle: (request) => readRole(request),
    },
    {
      method: 'GET',
      pattern: /\/accounts\/me$/,
      handle: (request) => readAccount(request),
    },
  );
}

/* ------------------------------------------------------------------------- */
/* Handlers                                                                  */
/* ------------------------------------------------------------------------- */

function signIn(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const body = readBody<{ email?: unknown; password?: unknown }>(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    return failure(400, 'VALIDATION_ERROR', 'Email and password are required.');
  }

  const seeded = SEED_ACCOUNTS.find((entry) => entry.account.email.toLowerCase() === email);

  if (!seeded || seeded.password !== password || seeded.account.status !== 'ACTIVE') {
    recordAudit({
      accountId: seeded?.account.accountId ?? null,
      action: 'SIGN_IN',
      result: 'FAILURE',
      source: 'WEB',
    });
    return failure(401, 'UNAUTHORIZED', 'Invalid credentials.');
  }

  recordAudit({
    accountId: seeded.account.accountId,
    action: 'SIGN_IN',
    result: 'SUCCESS',
    source: 'WEB',
  });

  return ok<TokenResponse>({
    ...issueTokens(seeded),
    role: seeded.role,
  });
}

function refresh(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const body = readBody<{ refreshToken?: unknown }>(request);
  const token = typeof body.refreshToken === 'string' ? body.refreshToken : '';
  const payload = decodeJwt(token);

  if (!payload || payload.exp <= nowSeconds()) {
    return failure(401, 'UNAUTHORIZED', 'Refresh token is invalid or expired.');
  }

  const seeded = SEED_ACCOUNTS.find((entry) => entry.account.accountId === payload.sub);
  if (!seeded || seeded.account.status !== 'ACTIVE') {
    return failure(401, 'UNAUTHORIZED', 'Invalid credentials.');
  }

  // Rotation: a brand new pair is issued on every renewal, as documented.
  return ok<TokenResponse>({ ...issueTokens(seeded), role: seeded.role });
}

function signOut(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const token = bearerToken(request);
  const payload = token ? decodeJwt(token) : null;

  if (!payload || payload.exp <= nowSeconds()) {
    return failure(401, 'UNAUTHORIZED', 'Missing or invalid access token.');
  }

  if (token) {
    revokedAccess.add(token);
  }
  return ok<null>(null);
}

function readAccount(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const seeded = resolveAccount(request);
  return seeded ? ok<AccountView>(seeded.account) : unauthorized();
}

function readRole(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const seeded = resolveAccount(request);
  if (!seeded) {
    return unauthorized();
  }

  const assignment: RoleAssignmentView = {
    roleType: seeded.role,
    tenantId: seeded.tenantId,
    status: 'ACTIVE',
    validFrom: seeded.account.createdAt,
    validTo: null,
  };
  return ok<RoleAssignmentView>(assignment);
}

/* ------------------------------------------------------------------------- */
/* Token emulation                                                            */
/* ------------------------------------------------------------------------- */

/** Access tokens already invalidated by `POST /authentication/sign-out`. */
const revokedAccess = new Set<string>();

function issueTokens(seeded: SeededAccount): Omit<TokenResponse, 'role'> {
  const exp = nowSeconds();
  return {
    accessToken: makeJwt(seeded, exp + ACCESS_TOKEN_TTL_SECONDS),
    refreshToken: makeJwt(seeded, exp + REFRESH_TOKEN_TTL_SECONDS),
    refreshExpiresAt: new Date((exp + REFRESH_TOKEN_TTL_SECONDS) * 1000).toISOString(),
  };
}

/**
 * Stateless JWT-shaped token. The mock cannot verify a signature, so validity
 * is decided from the payload only; that also keeps sessions working after a
 * full page reload, when the in-memory state is gone.
 */
function makeJwt(seeded: SeededAccount, exp: number): string {
  const encode = (value: unknown): string =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

  return [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: seeded.account.accountId, role: seeded.role, exp }),
    'spotgo-mock-signature',
  ].join('.');
}

function decodeJwt(token: string): JwtPayload | null {
  const part = token.split('.')[1];
  if (!part) {
    return null;
  }
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as Partial<JwtPayload>;
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
      return null;
    }
    return payload as JwtPayload;
  } catch {
    return null;
  }
}

function bearerToken(request: HttpRequest<unknown>): string | null {
  const header = request.headers.get('Authorization');
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;
}

/** Resolves the caller of a request from its bearer token (also used by `accounts.mock.ts`). */
export function resolveAccount(request: HttpRequest<unknown>): SeededAccount | null {
  const token = bearerToken(request);
  if (!token || revokedAccess.has(token)) {
    return null;
  }

  const payload = decodeJwt(token);
  if (!payload || payload.exp <= nowSeconds()) {
    return null;
  }

  const seeded = SEED_ACCOUNTS.find((entry) => entry.account.accountId === payload.sub) ?? null;

  // Any status other than ACTIVE revokes the account's sessions (`22-bounded-2.md`):
  // an access token issued before the change stops working immediately.
  return seeded && seeded.account.status === 'ACTIVE' ? seeded : null;
}

/* ------------------------------------------------------------------------- */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------- */

function readBody<T>(request: HttpRequest<unknown>): Partial<T> {
  return (request.body ?? {}) as Partial<T>;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function ok<T>(body: T): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status: 200, body }));
}

function unauthorized(): Observable<HttpEvent<unknown>> {
  return failure(401, 'UNAUTHORIZED', 'Missing or invalid access token.');
}

function failure(status: number, code: string, message: string): Observable<HttpEvent<unknown>> {
  return throwError(
    () => new HttpErrorResponse({ status, error: { code, message } }),
  );
}

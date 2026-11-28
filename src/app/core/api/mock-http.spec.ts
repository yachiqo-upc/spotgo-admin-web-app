import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { SeededAccount } from '../auth/auth.mock';
import { failure, fixtureId, guardedBySuperAdmin, ok } from './mock-http';

/** Seeded SuperAdmin (`auth.mock.ts`). */
const SUPER_ADMIN_ID = '00000000-0000-4000-8000-000000000001';
/** Seeded Driver, ACTIVE (`auth.mock.ts`). */
const DRIVER_ID = '00000000-0000-4000-8000-000000000021';
/** Seeded Driver, SUSPENDED (`auth.mock.ts`). */
const SUSPENDED_ID = '00000000-0000-4000-8000-000000000022';

/**
 * Builds a JWT-shaped token exactly like the seeded IAM mock: the signature
 * cannot be verified, so validity comes from the payload (`sub`, `exp`) only.
 */
function bearer(sub: string, expSeconds: number): string {
  const encode = (value: unknown): string =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

  return [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub, role: 'SUPER_ADMIN', exp: expSeconds }),
    'spotgo-mock-signature',
  ].join('.');
}

/** `GET` request carrying the given bearer token, or no Authorization header. */
function requestWith(token: string | null): HttpRequest<unknown> {
  const request = new HttpRequest('GET', '/api/v1/tenants');
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Result of one mocked call: either the response or the error envelope. */
interface CallResult {
  readonly response: HttpResponse<unknown> | null;
  readonly error: HttpErrorResponse | null;
}

/** Subscribes to a mocked call and captures its outcome. */
function settle(call: ReturnType<typeof guardedBySuperAdmin>): Promise<CallResult> {
  return new Promise((resolve) => {
    let response: HttpResponse<unknown> | null = null;
    let error: HttpErrorResponse | null = null;
    call.subscribe({
      next: (event) => (response = event as HttpResponse<unknown>),
      error: (err: unknown) => (error = err as HttpErrorResponse),
    });
    resolve({ response, error });
  });
}

describe('mock HTTP helpers', () => {
  describe('ok', () => {
    it('answers with a 200 response carrying the body', async () => {
      const event = await firstValueFrom(ok({ hello: 'world' }));
      const response = event as HttpResponse<unknown>;

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ hello: 'world' });
    });

    it('supports custom success statuses', async () => {
      const event = await firstValueFrom(ok(null, 204));

      expect((event as HttpResponse<unknown>).status).toBe(204);
    });
  });

  describe('failure', () => {
    it('answers with the documented { code, message } envelope', async () => {
      const caught = (await firstValueFrom(failure(409, 'DUPLICATE', 'Already exists')).catch(
        (err: unknown) => err,
      )) as HttpErrorResponse;

      expect(caught.status).toBe(409);
      expect(caught.error).toEqual({ code: 'DUPLICATE', message: 'Already exists' });
    });
  });

  describe('fixtureId', () => {
    it('zero-pads group and number into a readable fixture UUID', () => {
      expect(fixtureId(2, 7)).toBe('00000000-0000-4000-8000-000002000007');
      expect(fixtureId(12, 345)).toBe('00000000-0000-4000-8000-000012000345');
      expect(fixtureId(0, 0)).toBe('00000000-0000-4000-8000-000000000000');
    });
  });

  describe('guardedBySuperAdmin', () => {
    /** Handler that records whether it ran and with which caller. */
    interface Tracking {
      readonly handler: (caller: SeededAccount) => ReturnType<typeof ok>;
      readonly ran: () => boolean;
      readonly caller: () => SeededAccount | null;
    }

    function trackingHandler(): Tracking {
      let ran = false;
      let caller: SeededAccount | null = null;
      return {
        handler: (resolved) => {
          ran = true;
          caller = resolved;
          return ok({ ok: true });
        },
        ran: () => ran,
        caller: () => caller,
      };
    }

    it('rejects a request without a token with 401', async () => {
      const track = trackingHandler();
      const { response, error } = await settle(
        guardedBySuperAdmin(requestWith(null), track.handler),
      );

      expect(response).toBeNull();
      expect(error?.status).toBe(401);
      expect(error?.error).toEqual({
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid access token.',
      });
      expect(track.ran()).toBeFalse();
    });

    it('rejects an expired token with 401', async () => {
      const track = trackingHandler();
      const { error } = await settle(
        guardedBySuperAdmin(requestWith(bearer(SUPER_ADMIN_ID, nowSeconds() - 60)), track.handler),
      );

      expect(error?.status).toBe(401);
      expect(track.ran()).toBeFalse();
    });

    it('rejects a non-SuperAdmin caller with 403', async () => {
      const track = trackingHandler();
      const { error } = await settle(
        guardedBySuperAdmin(requestWith(bearer(DRIVER_ID, nowSeconds() + 60)), track.handler),
      );

      expect(error?.status).toBe(403);
      expect(error?.error).toEqual({
        code: 'FORBIDDEN',
        message: 'This operation requires the SUPER_ADMIN role.',
      });
      expect(track.ran()).toBeFalse();
    });

    it('rejects a caller whose account is no longer ACTIVE with 401', async () => {
      const track = trackingHandler();
      const { error } = await settle(
        guardedBySuperAdmin(requestWith(bearer(SUSPENDED_ID, nowSeconds() + 60)), track.handler),
      );

      expect(error?.status).toBe(401);
      expect(track.ran()).toBeFalse();
    });

    it('runs the handler for an ACTIVE SuperAdmin', async () => {
      const track = trackingHandler();
      const { response, error } = await settle(
        guardedBySuperAdmin(requestWith(bearer(SUPER_ADMIN_ID, nowSeconds() + 60)), track.handler),
      );

      expect(error).toBeNull();
      expect(track.ran()).toBeTrue();
      expect(track.caller()?.account.accountId).toBe(SUPER_ADMIN_ID);
      expect(track.caller()?.role).toBe('SUPER_ADMIN');
      expect(response?.status).toBe(200);
      expect(response?.body).toEqual({ ok: true });
    });
  });
});

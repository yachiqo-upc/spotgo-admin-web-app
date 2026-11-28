import { HttpErrorResponse, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';

import { SeededAccount, resolveAccount } from '../auth/auth.mock';

/**
 * Small helpers shared by the mock modules written from Part 5 on.
 *
 * The mocks of Parts 2–4 keep their own private copies; unifying them is a
 * candidate cleanup for Part 6.
 */

/** 2xx response with a JSON body. */
export function ok<T>(body: T, status = 200): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status, body }));
}

/** Error response shaped like the documented envelope `{ code, message }`. */
export function failure(
  status: number,
  code: string,
  message: string,
): Observable<HttpEvent<unknown>> {
  return throwError(() => new HttpErrorResponse({ status, error: { code, message } }));
}

/**
 * Runs `handler` only for an authenticated SUPER_ADMIN, as the documented
 * contract requires: no (or revoked) token → 401, any other role → 403.
 */
export function guardedBySuperAdmin(
  request: HttpRequest<unknown>,
  handler: (caller: SeededAccount) => Observable<HttpEvent<unknown>>,
): Observable<HttpEvent<unknown>> {
  const caller = resolveAccount(request);
  if (!caller) {
    return failure(401, 'UNAUTHORIZED', 'Missing or invalid access token.');
  }
  if (caller.role !== 'SUPER_ADMIN') {
    return failure(403, 'FORBIDDEN', 'This operation requires the SUPER_ADMIN role.');
  }
  return handler(caller);
}

/**
 * Fixture-shaped UUID `00000000-0000-4000-8000-<group><number>` where both
 * parts are zero-padded to 6 digits, so ids stay readable and collision-free
 * across mock modules (`group` identifies the resource).
 */
export function fixtureId(group: number, n: number): string {
  return `00000000-0000-4000-8000-${String(group).padStart(6, '0')}${String(n).padStart(6, '0')}`;
}

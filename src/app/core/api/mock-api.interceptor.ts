import {
  HttpErrorResponse,
  HttpEvent,
  HttpRequest,
  HttpInterceptorFn,
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';

/**
 * One entry of the in-memory REST contract.
 *
 * Feature mocks register their routes here (see `MOCK_ROUTES.push(...)`) using
 * the exact paths and payloads documented for the real backend, for example:
 *
 *   MOCK_ROUTES.push({
 *     method: 'GET',
 *     pattern: /\/tenants$/,
 *     handle: () => of(new HttpResponse({ body: tenants })),
 *   });
 *
 * The path pattern is matched against the full request URL, which already
 * starts with `environment.apiBaseUrl` (`/api/v1`).
 */
export interface MockRoute {
  /** HTTP verb, upper case (GET, POST, PUT, PATCH, DELETE). */
  readonly method: string;
  /** RegExp tested against the request URL. */
  readonly pattern: RegExp;
  /** Returns the mocked response for the given request. */
  readonly handle: (request: HttpRequest<unknown>) => Observable<HttpEvent<unknown>>;
}

/** Registry populated by the seeded mock modules of every feature. */
export const MOCK_ROUTES: MockRoute[] = [];

/**
 * Serves the seeded mock API while `environment.useMockApi` is `true`.
 *
 * Requests that do not belong to the REST contract, or that have no registered
 * mock yet, are not forwarded to the network: the interceptor answers them with
 * a 404 shaped like the documented error envelope
 * (`{ code, message }`), which is exactly what a real backend returns for an
 * unknown route. This keeps the frontend fully offline until the backend team
 * flips `useMockApi` to `false`.
 */
export const mockApiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!environment.useMockApi || !request.url.startsWith(environment.apiBaseUrl)) {
    return next(request);
  }

  const route = MOCK_ROUTES.find(
    (candidate) =>
      candidate.method === request.method.toUpperCase() && candidate.pattern.test(request.url),
  );

  if (!route) {
    return throwError(
      () =>
        new HttpErrorResponse({
          error: {
            code: 'NOT_FOUND',
            message: `No mock registered for ${request.method} ${request.url}`,
          },
          status: 404,
          statusText: 'Not Found',
          url: request.url,
        }),
    );
  }

  return route.handle(request);
};

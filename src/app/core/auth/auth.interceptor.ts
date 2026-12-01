import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Paths that must never carry (nor trigger a refresh for) an `Authorization`
 * header. `sign-out` is deliberately excluded: the backend revokes the session
 * identified by the bearer token, exactly as the Android client does.
 */
function isPublicAuthUrl(url: string): boolean {
  return url.includes('/authentication/') && !url.endsWith('/sign-out');
}

/**
 * Adds `Authorization: Bearer <accessToken>` to every protected request and,
 * on a 401, renews the session once through `POST /authentication/refresh`
 * before replaying the original request.
 *
 * Registered before `mockApiInterceptor`, so the mock API receives the very
 * same header the real backend would.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);

  if (!request.url.startsWith(`${environment.apiBaseUrl}/`) ||
      isPublicAuthUrl(request.url) || request.headers.has('Authorization')) {
    return next(request);
  }

  const session = auth.session();
  if (!session) {
    return next(request);
  }

  const withBearer = (token: string): typeof request =>
    request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return next(withBearer(session.accessToken)).pipe(
    catchError((error: unknown) => {
      const unauthorized = error instanceof HttpErrorResponse && error.status === 401;
      if (!unauthorized) {
        return throwError(() => error);
      }

      const latest = auth.session();
      if (latest?.accessToken && latest.accessToken !== session.accessToken) {
        return next(withBearer(latest.accessToken));
      }
      return auth.refresh().pipe(
        switchMap((refreshed) =>
          refreshed
            ? next(withBearer(refreshed.accessToken))
            : throwError(() => error),
        ),
      );
    }),
  );
};

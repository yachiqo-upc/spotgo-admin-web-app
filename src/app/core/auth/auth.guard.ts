import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/** Guards every page of the console behind a SuperAdmin session. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);

  if (auth.isAuthenticated() && auth.role() === 'SUPER_ADMIN') {
    return true;
  }

  return inject(Router).createUrlTree(['/sign-in'], {
    queryParams: { returnUrl: state.url },
  });
};

/** Keeps an already signed-in SuperAdmin away from the sign-in page. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);

  if (auth.isAuthenticated() && auth.role() === 'SUPER_ADMIN') {
    return inject(Router).createUrlTree(['/overview']);
  }

  return true;
};

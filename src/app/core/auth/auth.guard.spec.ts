import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { provideRouter } from '@angular/router';

import { UserRole } from './auth.models';
import { authGuard, guestGuard } from './auth.guard';
import { AuthService } from './auth.service';

describe('auth guards', () => {
  /** Session state the stub AuthService reports to the guards. */
  let authenticated: boolean;
  let role: UserRole | null;

  const authStub = {
    isAuthenticated: () => authenticated,
    role: () => role,
  };

  beforeEach(() => {
    authenticated = false;
    role = null;
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authStub }],
    });
  });

  /** Runs a `CanActivateFn` inside the TestBed injection context. */
  function run<T>(guard: (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => T): T {
    const route = {} as ActivatedRouteSnapshot;
    const state = { url: '/tenants' } as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => guard(route, state));
  }

  describe('authGuard', () => {
    it('lets an authenticated SuperAdmin through', () => {
      authenticated = true;
      role = 'SUPER_ADMIN';

      expect(run(authGuard)).toBeTrue();
    });

    it('redirects a visitor to sign-in keeping the original URL', () => {
      const tree = run(authGuard) as UrlTree;

      expect(tree).toBeInstanceOf(UrlTree);
      const router = TestBed.inject(Router);
      expect(router.serializeUrl(tree)).toBe('/sign-in?returnUrl=%2Ftenants');
    });

    it('redirects an authenticated non-SuperAdmin to sign-in', () => {
      authenticated = true;
      role = 'PARKING_ADMIN';

      const tree = run(authGuard) as UrlTree;

      expect(tree).toBeInstanceOf(UrlTree);
      expect(TestBed.inject(Router).serializeUrl(tree)).toContain('/sign-in');
    });
  });

  describe('guestGuard', () => {
    it('lets a visitor through to the sign-in page', () => {
      expect(run(guestGuard)).toBeTrue();
    });

    it('redirects an authenticated SuperAdmin to the overview', () => {
      authenticated = true;
      role = 'SUPER_ADMIN';

      const tree = run(guestGuard) as UrlTree;

      expect(tree).toBeInstanceOf(UrlTree);
      expect(TestBed.inject(Router).serializeUrl(tree)).toBe('/overview');
    });

    it('lets an authenticated non-SuperAdmin past (the sign-in page shows the error)', () => {
      authenticated = true;
      role = 'DRIVER';

      expect(run(guestGuard)).toBeTrue();
    });
  });
});

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { AccountView, AuthSession, RoleAssignmentView, SignInResult } from './auth.models';
import { AuthService } from './auth.service';

const API = environment.apiBaseUrl;
const STORAGE_KEY = 'spotgo.admin.session';

/** Account returned by `GET /accounts/me`. */
const ACCOUNT: AccountView = {
  accountId: '00000000-0000-4000-8000-000000000001',
  email: 'superadmin@spotgo.pe',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

/** Role assignment returned by `GET /accounts/me/role`. */
const ASSIGNMENT: RoleAssignmentView = {
  roleType: 'SUPER_ADMIN',
  tenantId: null,
  status: 'ACTIVE',
  validFrom: null,
  validTo: null,
};

const TOKENS = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  refreshExpiresAt: '2026-12-31T00:00:00.000Z',
  role: 'SUPER_ADMIN',
};

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  /** Runs the full happy-path sign-in (sign-in call plus the profile forkJoin). */
  function completeSignIn(): SignInResult | undefined {
    let result: SignInResult | undefined;
    service.signIn({ email: 'superadmin@spotgo.pe', password: 'SpotGo2026!' }).subscribe((r) => {
      result = r;
    });

    httpMock.expectOne(`${API}/authentication/sign-in`).flush(TOKENS);
    httpMock.expectOne(`${API}/accounts/me`).flush(ACCOUNT);
    httpMock.expectOne(`${API}/accounts/me/role`).flush(ASSIGNMENT);
    return result;
  }

  describe('signIn', () => {
    it('rejects blank credentials without calling the API', () => {
      let result: SignInResult | undefined;
      service.signIn({ email: '   ', password: '' }).subscribe((r) => {
        result = r;
      });

      expect(result).toEqual({ ok: false, error: 'INVALID_INPUT' });
      httpMock.expectNone(() => true);
    });

    it('trims the email and persists a SUPER_ADMIN session', () => {
      let result: SignInResult | undefined;
      service.signIn({ email: '  superadmin@spotgo.pe  ', password: 'SpotGo2026!' }).subscribe(
        (r) => {
          result = r;
        },
      );

      const signInReq = httpMock.expectOne(`${API}/authentication/sign-in`);
      expect(signInReq.request.method).toBe('POST');
      expect(signInReq.request.body).toEqual({
        email: 'superadmin@spotgo.pe',
        password: 'SpotGo2026!',
      });
      signInReq.flush(TOKENS);

      const meReq = httpMock.expectOne(`${API}/accounts/me`);
      expect(meReq.request.headers.get('Authorization')).toBe('Bearer access-token');
      meReq.flush(ACCOUNT);
      httpMock.expectOne(`${API}/accounts/me/role`).flush(ASSIGNMENT);

      expect(result?.ok).toBeTrue();
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.role()).toBe('SUPER_ADMIN');
      expect(service.email()).toBe('superadmin@spotgo.pe');
      expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    });

    it('rejects a non-SuperAdmin account with FORBIDDEN and no session', () => {
      let result: SignInResult | undefined;
      service.signIn({ email: 'ana.parking@spotgo.pe', password: 'Parking2026!' }).subscribe((r) => {
        result = r;
      });

      httpMock.expectOne(`${API}/authentication/sign-in`).flush(TOKENS);
      httpMock.expectOne(`${API}/accounts/me`).flush(ACCOUNT);
      httpMock.expectOne(`${API}/accounts/me/role`).flush({
        ...ASSIGNMENT,
        roleType: 'PARKING_ADMIN',
      } satisfies RoleAssignmentView);

      expect(result).toEqual({ ok: false, error: 'FORBIDDEN' });
      expect(service.isAuthenticated()).toBeFalse();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('classifies a 401 from the API as INVALID_CREDENTIALS', () => {
      let result: SignInResult | undefined;
      service.signIn({ email: 'superadmin@spotgo.pe', password: 'wrong' }).subscribe((r) => {
        result = r;
      });

      httpMock.expectOne(`${API}/authentication/sign-in`).flush(
        { code: 'INVALID_CREDENTIALS', message: 'Bad credentials' },
        { status: 401, statusText: 'Unauthorized' },
      );

      expect(result).toEqual({ ok: false, error: 'INVALID_CREDENTIALS' });
      expect(service.isAuthenticated()).toBeFalse();
    });

    it('falls back to the sign-in role when the role endpoint fails', () => {
      let result: SignInResult | undefined;
      service.signIn({ email: 'superadmin@spotgo.pe', password: 'SpotGo2026!' }).subscribe((r) => {
        result = r;
      });

      httpMock.expectOne(`${API}/authentication/sign-in`).flush(TOKENS);
      httpMock.expectOne(`${API}/accounts/me`).flush(ACCOUNT);
      httpMock.expectOne(`${API}/accounts/me/role`).flush(
        { code: 'NOT_FOUND', message: 'No assignment' },
        { status: 404, statusText: 'Not Found' },
      );

      expect(result?.ok).toBeTrue();
      expect(service.role()).toBe('SUPER_ADMIN');
    });
  });

  describe('refresh', () => {
    it('returns null without calling the API when there is no session', () => {
      let session: AuthSession | null | undefined;
      service.refresh().subscribe((s) => {
        session = s;
      });

      expect(session).toBeNull();
      httpMock.expectNone(() => true);
    });

    it('rotates the tokens and updates the persisted session', () => {
      completeSignIn();

      let session: AuthSession | null | undefined;
      service.refresh().subscribe((s) => {
        session = s;
      });

      const req = httpMock.expectOne(`${API}/authentication/refresh`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ refreshToken: 'refresh-token' });
      req.flush({ accessToken: 'access-2', refreshToken: 'refresh-2' });

      expect(session?.accessToken).toBe('access-2');
      expect(session?.refreshToken).toBe('refresh-2');
      expect(service.session()?.accessToken).toBe('access-2');
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain('access-2');
    });

    it('clears the session when the refresh is rejected', () => {
      completeSignIn();

      let session: AuthSession | null | undefined;
      service.refresh().subscribe((s) => {
        session = s;
      });

      httpMock.expectOne(`${API}/authentication/refresh`).flush(
        { code: 'REFRESH_REVOKED', message: 'Refresh token revoked' },
        { status: 401, statusText: 'Unauthorized' },
      );

      expect(session).toBeNull();
      expect(service.isAuthenticated()).toBeFalse();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });

  describe('signOut', () => {
    it('revokes the session and always clears the local state', () => {
      completeSignIn();

      service.signOut().subscribe();
      httpMock.expectOne(`${API}/authentication/sign-out`).flush(null, {
        status: 204,
        statusText: 'No Content',
      });

      expect(service.isAuthenticated()).toBeFalse();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('clears the local session even when the revoke request fails', () => {
      completeSignIn();

      service.signOut().subscribe();
      httpMock.expectOne(`${API}/authentication/sign-out`).flush(
        { code: 'SERVER_ERROR', message: 'Boom' },
        { status: 500, statusText: 'Server Error' },
      );

      expect(service.isAuthenticated()).toBeFalse();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('does not call the API when there is no session', () => {
      service.signOut().subscribe();
      httpMock.expectNone(() => true);
      expect(service.isAuthenticated()).toBeFalse();
    });
  });
});

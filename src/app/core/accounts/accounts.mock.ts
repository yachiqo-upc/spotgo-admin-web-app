import { HttpEvent, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { MOCK_ROUTES } from '../api/mock-api.interceptor';
import { SEED_ACCOUNTS, SeededAccount, resolveAccount } from '../auth/auth.mock';
import { findMockTenant } from '../tenants/tenants.mock';
import {
  ACCOUNT_STATUSES,
  auditActionCode,
  AccountView,
  AssignRoleRequest,
  AuditEntryView,
  ChangeAccountStatusRequest,
  Page,
  ProvisionParkingAdminRequest,
  ProvisionParkingAdminResult,
  RoleAssignmentView,
  USER_ROLES,
} from './account.models';
import { auditEntriesNewestFirst, recordAudit } from './audit.store';

/**
 * Role assignments changed from the console. Accounts that were never touched
 * derive their assignment from `SEED_ACCOUNTS` (see `assignmentOf`).
 */
const ASSIGNMENT_OVERRIDES = new Map<string, RoleAssignmentView>();

let registered = false;

/**
 * Registers the `/accounts` administration routes and `/audit-entries` of the
 * documented REST contract into the mock API registry. Idempotent.
 *
 * Must run after `registerAuthMocks()` so `/accounts/me` and
 * `/accounts/me/role` keep resolving to the authenticated caller.
 *
 * Every route is SUPER_ADMIN only, as documented: no token → 401, another
 * role → 403. Accounts live in `SEED_ACCOUNTS` (shared with the auth mock), so
 * changes are visible to sign-in / refresh immediately.
 */
export function registerAccountMocks(): void {
  if (!environment.useMockApi || registered) {
    return;
  }
  registered = true;

  MOCK_ROUTES.push(
    { method: 'GET', pattern: /\/accounts$/, handle: (r) => guarded(r, () => listAccounts()) },
    {
      method: 'POST',
      pattern: /\/accounts\/parking-admin$/,
      handle: (r) => guarded(r, () => provisionParkingAdmin(r)),
    },
    {
      method: 'GET',
      pattern: /\/accounts\/[^/]+\/role$/,
      handle: (r) => guarded(r, () => readRole(r)),
    },
    {
      method: 'PUT',
      pattern: /\/accounts\/[^/]+\/role$/,
      handle: (r) => guarded(r, (caller) => assignRole(r, caller)),
    },
    {
      method: 'PATCH',
      pattern: /\/accounts\/[^/]+\/status$/,
      handle: (r) => guarded(r, (caller) => changeStatus(r, caller)),
    },
    {
      method: 'GET',
      pattern: /\/accounts\/[^/]+$/,
      handle: (r) => guarded(r, () => readAccount(r)),
    },
    {
      method: 'GET',
      pattern: /\/audit-entries$/,
      handle: (r) => guarded(r, () => listAudit(r)),
    },
    {
      method: 'GET',
      pattern: /\/audit-entries\/actions$/,
      handle: (r) => guarded(r, () => ok(
        [...new Set(auditEntriesNewestFirst().map((entry) => auditActionCode(entry.action)))]
          .sort(),
      )),
    },
  );
}

/* ------------------------------------------------------------------------- */
/* Handlers                                                                  */
/* ------------------------------------------------------------------------- */

function listAccounts(): Observable<HttpEvent<unknown>> {
  return ok<AccountView[]>(SEED_ACCOUNTS.map((entry) => entry.account));
}

function readAccount(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const seeded = findSeeded(accountIdOf(request));
  return seeded ? ok<AccountView>(seeded.account) : failure(404, 'NOT_FOUND', 'Account not found.');
}

function readRole(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const seeded = findSeeded(accountIdOf(request));
  return seeded
    ? ok<RoleAssignmentView>(assignmentOf(seeded))
    : failure(404, 'NOT_FOUND', 'Account not found.');
}

function changeStatus(
  request: HttpRequest<unknown>,
  caller: SeededAccount,
): Observable<HttpEvent<unknown>> {
  const accountId = accountIdOf(request);
  const index = SEED_ACCOUNTS.findIndex((entry) => entry.account.accountId === accountId);
  if (index < 0) {
    return failure(404, 'NOT_FOUND', 'Account not found.');
  }

  const status = readBody<ChangeAccountStatusRequest>(request).status;
  if (!status || !ACCOUNT_STATUSES.includes(status)) {
    return failure(400, 'VALIDATION_ERROR', 'status must be a valid AccountStatus.');
  }
  if (status === 'PENDING') {
    return failure(400, 'VALIDATION_ERROR', 'An account cannot be moved back to PENDING.');
  }
  if (caller.account.accountId === accountId) {
    return failure(409, 'SELF_MODIFICATION', 'You cannot change the status of your own account.');
  }

  const current = SEED_ACCOUNTS[index];
  const updated: SeededAccount = {
    ...current,
    account: { ...current.account, status, updatedAt: new Date().toISOString() },
  };
  SEED_ACCOUNTS[index] = updated;

  recordAudit({
    accountId,
    action: 'ACCOUNT_STATUS_CHANGED',
    result: 'SUCCESS',
    source: 'WEB',
  });

  return ok<AccountView>(updated.account);
}

function assignRole(
  request: HttpRequest<unknown>,
  caller: SeededAccount,
): Observable<HttpEvent<unknown>> {
  const accountId = accountIdOf(request);
  const index = SEED_ACCOUNTS.findIndex((entry) => entry.account.accountId === accountId);
  if (index < 0) {
    return failure(404, 'NOT_FOUND', 'Account not found.');
  }

  const body = readBody<AssignRoleRequest>(request);
  if (!body.roleType || !USER_ROLES.includes(body.roleType)) {
    return failure(400, 'VALIDATION_ERROR', 'roleType must be a valid UserRole.');
  }
  if (caller.account.accountId === accountId) {
    return failure(409, 'SELF_MODIFICATION', 'You cannot change the role of your own account.');
  }

  let tenantId: string | null = null;
  if (body.roleType === 'PARKING_ADMIN') {
    if (!body.tenantId) {
      return failure(400, 'VALIDATION_ERROR', 'tenantId is required for PARKING_ADMIN.');
    }
    const tenant = findMockTenant(body.tenantId);
    if (!tenant) {
      return failure(404, 'TENANT_NOT_FOUND', 'Tenant not found.');
    }
    if (tenant.status !== 'ACTIVE') {
      return failure(409, 'TENANT_INACTIVE', 'The Tenant is not active.');
    }
    tenantId = tenant.tenantId;
  } else if (body.tenantId) {
    return failure(400, 'VALIDATION_ERROR', 'tenantId is only allowed for PARKING_ADMIN.');
  }

  const current = SEED_ACCOUNTS[index];
  const now = new Date().toISOString();
  SEED_ACCOUNTS[index] = {
    ...current,
    role: body.roleType,
    tenantId,
    account: { ...current.account, updatedAt: now },
  };

  const assignment: RoleAssignmentView = {
    roleType: body.roleType,
    tenantId,
    status: 'ACTIVE',
    validFrom: now,
    validTo: null,
  };
  ASSIGNMENT_OVERRIDES.set(accountId, assignment);

  recordAudit({ accountId, action: 'ROLE_ASSIGNED', result: 'SUCCESS', source: 'WEB' });

  return ok<RoleAssignmentView>(assignment);
}

/**
 * US15: creates the PARKING_ADMIN account (PENDING until the admin completes
 * the setup), its single role assignment and profile, bound to one active
 * Tenant, and "emails" the setup code.
 */
function provisionParkingAdmin(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const body = readBody<ProvisionParkingAdminRequest>(request);

  // Scenario 2: incomplete data.
  const email = body.email?.trim().toLowerCase() ?? '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return failure(400, 'VALIDATION_ERROR', 'email is required and must be a valid email address.');
  }
  if (!body.firstName?.trim()) return failure(400, 'VALIDATION_ERROR', 'firstName is required.');
  if (!body.lastName?.trim()) return failure(400, 'VALIDATION_ERROR', 'lastName is required.');
  if (!body.phone?.trim()) return failure(400, 'VALIDATION_ERROR', 'phone is required.');
  if (!body.tenantId) return failure(400, 'VALIDATION_ERROR', 'tenantId is required.');

  // Scenario 2: inactive client.
  const tenant = findMockTenant(body.tenantId);
  if (!tenant) {
    return failure(404, 'TENANT_NOT_FOUND', 'Tenant not found.');
  }
  if (tenant.status !== 'ACTIVE') {
    return failure(409, 'TENANT_INACTIVE', 'The Tenant is not active.');
  }

  // Scenario 2: the same identity already exists.
  if (SEED_ACCOUNTS.some((entry) => entry.account.email.toLowerCase() === email)) {
    return failure(409, 'DUPLICATE_ACCOUNT', 'An account with this email already exists.');
  }

  // Scenario 1: account + single role + profile, one Tenant, invitation sent.
  const now = new Date().toISOString();
  const accountId = newUuid();
  SEED_ACCOUNTS.push({
    account: { accountId, email, status: 'PENDING', createdAt: now, updatedAt: now },
    role: 'PARKING_ADMIN',
    tenantId: tenant.tenantId,
    // Never matches a sign-in: the admin sets the real password with the setup code.
    password: '',
  });

  recordAudit({ accountId, action: 'ACCOUNT_CREATED', result: 'SUCCESS', source: 'WEB' });
  recordAudit({ accountId, action: 'ROLE_ASSIGNED', result: 'SUCCESS', source: 'WEB' });
  recordAudit({ accountId, action: 'PARKING_ADMIN_PROVISIONED', result: 'SUCCESS', source: 'WEB' });

  return ok<ProvisionParkingAdminResult>(
    {
      accountId,
      profileId: newUuid(),
      email,
      tenantId: tenant.tenantId,
      roleType: 'PARKING_ADMIN',
      status: 'PENDING',
      invitationSent: true,
      setupCode: newSetupCode(),
    },
    201,
  );
}

function listAudit(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const page = Math.max(0, toInt(request.params.get('page'), 0));
  const size = Math.min(100, Math.max(1, toInt(request.params.get('size'), 20)));
  const accountId = request.params.get('accountId');

  const action = request.params.get('action');
  const result = request.params.get('result');
  const all = auditEntriesNewestFirst().filter((entry) => {
    const code = auditActionCode(entry.action);
    return (!accountId || entry.accountId === accountId) &&
      (!action || code === action) &&
      (!result || entry.result === result);
  });
  const start = page * size;

  return ok<Page<AuditEntryView>>({
    content: all.slice(start, start + size),
    number: page,
    size,
    totalElements: all.length,
    totalPages: Math.ceil(all.length / size),
  });
}

/* ------------------------------------------------------------------------- */
/* Authorization                                                             */
/* ------------------------------------------------------------------------- */

/** Runs `handler` only for an authenticated SUPER_ADMIN, as the documented contract requires. */
function guarded(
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

/* ------------------------------------------------------------------------- */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------- */

function findSeeded(accountId: string): SeededAccount | undefined {
  return SEED_ACCOUNTS.find((entry) => entry.account.accountId === accountId);
}

function assignmentOf(seeded: SeededAccount): RoleAssignmentView {
  return (
    ASSIGNMENT_OVERRIDES.get(seeded.account.accountId) ?? {
      roleType: seeded.role,
      tenantId: seeded.tenantId,
      status: 'ACTIVE',
      validFrom: seeded.account.createdAt,
      validTo: null,
    }
  );
}

function accountIdOf(request: HttpRequest<unknown>): string {
  const match = /\/accounts\/([^/?]+)/.exec(request.url);
  return match?.[1] ?? '';
}

function readBody<T>(request: HttpRequest<unknown>): Partial<T> {
  return (request.body ?? {}) as Partial<T>;
}

function toInt(value: string | null, fallback: number): number {
  const parsed = value === null ? Number.NaN : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Fixture-shaped UUID, consistent with the identifiers used in the docs. */
function newUuid(): string {
  const hex = '0123456789abcdef';
  let tail = '';
  for (let i = 0; i < 12; i += 1) {
    tail += hex[Math.floor(Math.random() * 16)];
  }
  return `00000000-0000-4000-8000-${tail}`;
}

/** Demo-only setup code, e.g. `K7QX-92MD`. */
function newSetupCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (): string => alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`;
}

function ok<T>(body: T, status = 200): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status, body }));
}

function failure(status: number, code: string, message: string): Observable<HttpEvent<unknown>> {
  return throwError(() => new HttpErrorResponse({ status, error: { code, message } }));
}

import { HttpEvent, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { MOCK_ROUTES } from '../api/mock-api.interceptor';
import { CreateTenantRequest, OnboardTenantRequest, TenantView, UpdateTenantRequest } from './tenant.models';

/**
 * Seeded Tenants. IDs follow the fixture convention of the documented
 * examples (`00000000-0000-4000-8000-…`); the two first ones back the
 * Parking Admin accounts seeded in `auth.mock.ts`.
 *
 * The list is mutable on purpose: `POST /tenants/onboard` appends to it, so a
 * tenant created from the wizard shows up immediately in the list for the rest
 * of the session.
 */
const TENANTS: TenantView[] = [
  {
    tenantId: '00000000-0000-4000-8000-000000000101',
    name: 'Miraflores Central Parking',
    status: 'ACTIVE',
    address: 'Av. Larco 1234, Miraflores, Lima 15074, Peru',
    coordinates: { latitude: -12.1215, longitude: -77.0305 },
    contactData: {
      email: 'operations@mirafloresparking.pe',
      phone: '+51 987 654 321',
      website: 'https://mirafloresparking.pe',
    },
    rules: {
      tariff_rules: { period_minutes: 60, price_per_period: 4.5 },
      overstay_tolerance_minutes: 15,
      lock_duration_minutes: 10,
      allocation_rules: { allow_adjacent_reassignment: true },
      coexistence_rules: [
        'Maximum speed of 10 km/h',
        'Do not block circulation lanes',
        'Respect the marked spots',
      ],
    },
    createdAt: '2026-01-20T10:00:00.000Z',
    updatedAt: '2026-06-01T09:30:00.000Z',
  },
  {
    tenantId: '00000000-0000-4000-8000-000000000102',
    name: 'San Isidro Business Park',
    status: 'ACTIVE',
    address: 'Av. Javier Prado Este 4500, San Isidro, Lima 15073, Peru',
    coordinates: { latitude: -12.0965, longitude: -77.0244 },
    contactData: {
      email: 'admin@sanisidropark.pe',
      phone: '+51 912 345 678',
    },
    rules: {
      tariff_rules: { period_minutes: 30, price_per_period: 3.0 },
      overstay_tolerance_minutes: 10,
      lock_duration_minutes: 15,
      coexistence_rules: ['EV charging spots are for charging vehicles only'],
    },
    createdAt: '2026-02-11T15:45:00.000Z',
    updatedAt: '2026-05-28T16:20:00.000Z',
  },
  {
    tenantId: '00000000-0000-4000-8000-000000000103',
    name: 'Callao Harbor Garage',
    status: 'SUSPENDED',
    address: 'Av. Naciones Unidas 500, Callao, Peru',
    coordinates: { latitude: -12.0464, longitude: -77.1436 },
    contactData: { email: 'contacto@callaoharbor.pe' },
    rules: {
      tariff_rules: { period_minutes: 60, price_per_period: 5.0 },
      overstay_tolerance_minutes: 20,
      lock_duration_minutes: 10,
      coexistence_rules: [],
    },
    createdAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-06-15T08:00:00.000Z',
  },
];

/** Looks a seeded/created Tenant up by id (used by the accounts mock to validate Tenant rules). */
export function findMockTenant(tenantId: string): TenantView | undefined {
  return TENANTS.find((entry) => entry.tenantId === tenantId);
}

let registered = false;

/**
 * Registers the `tenants` routes of the documented REST contract into the mock
 * API registry. Idempotent, so it is safe to call from `app.config.ts`.
 */
export function registerTenantMocks(): void {
  if (!environment.useMockApi || registered) {
    return;
  }
  registered = true;

  MOCK_ROUTES.push(
    {
      method: 'GET',
      pattern: /\/tenants$/,
      handle: () => ok<TenantView[]>([...TENANTS]),
    },
    {
      method: 'POST',
      pattern: /\/tenants\/onboard$/,
      handle: (request) => onboard(request),
    },
    {
      method: 'POST',
      pattern: /\/tenants$/,
      handle: (request) => createTenant(request),
    },
    {
      method: 'GET',
      pattern: /\/tenants\/[^/]+$/,
      handle: (request) => readTenant(request),
    },
    {
      method: 'PUT',
      pattern: /\/tenants\/[^/]+$/,
      handle: (request) => updateTenant(request),
    },
  );
}

/* ------------------------------------------------------------------------- */
/* Handlers                                                                  */
/* ------------------------------------------------------------------------- */

function onboard(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const body = readBody<Partial<OnboardTenantRequest>>(request);
  const error = validateOnboard(body);

  if (error) {
    return failure(400, 'VALIDATION_ERROR', error);
  }

  const draft = body as OnboardTenantRequest;

  // US14 scenario 1: Tenant + single Parking Facility created atomically; the
  // Parking Admin account/profile and the invitation are emulated as sent.
  const now = new Date().toISOString();
  const tenant: TenantView = {
    tenantId: newUuid(),
    name: draft.name.trim(),
    ruc: draft.ruc,
    status: 'ACTIVE',
    address: draft.address.trim(),
    coordinates: draft.coordinates,
    contactData: draft.contactData,
    rules: draft.rules,
    createdAt: now,
    updatedAt: now,
  };
  TENANTS.push(tenant);

  return ok({
    tenant,
    adminAccountId: newUuid(),
    adminProfileId: newUuid(),
    invitationEmail: draft.parkingAdmin.email.trim().toLowerCase(),
    invitationSent: true,
  });
}

function createTenant(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const body = readBody<Partial<CreateTenantRequest>>(request);

  if (!body.name?.trim() || !body.address?.trim()) {
    return failure(400, 'VALIDATION_ERROR', 'name and address are required.');
  }

  const now = new Date().toISOString();
  const tenant: TenantView = {
    tenantId: newUuid(),
    name: body.name.trim(),
    status: 'ACTIVE',
    address: body.address.trim(),
    coordinates: body.coordinates ?? { latitude: 0, longitude: 0 },
    contactData: body.contactData ?? {},
    rules: body.rules ?? defaultRules(),
    createdAt: now,
    updatedAt: now,
  };
  TENANTS.push(tenant);

  return ok<TenantView>(tenant, 201);
}

function readTenant(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const tenant = TENANTS.find((entry) => entry.tenantId === tenantIdOf(request));
  return tenant ? ok<TenantView>(tenant) : failure(404, 'NOT_FOUND', 'Tenant not found.');
}

function updateTenant(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const index = TENANTS.findIndex((entry) => entry.tenantId === tenantIdOf(request));
  if (index < 0) {
    return failure(404, 'NOT_FOUND', 'Tenant not found.');
  }

  const body = readBody<Partial<UpdateTenantRequest>>(request);
  const invalid = validateUpdate(body);
  if (invalid) {
    return failure(400, 'VALIDATION_ERROR', invalid);
  }

  const current = TENANTS[index];
  const updated: TenantView = {
    ...current,
    name: body.name?.trim() || current.name,
    address: body.address?.trim() || current.address,
    status: body.status ?? current.status,
    coordinates: body.coordinates ?? current.coordinates,
    contactData: body.contactData ?? current.contactData,
    rules: body.rules ?? current.rules,
    updatedAt: new Date().toISOString(),
  };
  TENANTS[index] = updated;

  return ok<TenantView>(updated);
}

/* ------------------------------------------------------------------------- */
/* Validation (US14 scenario 2: missing mandatory information)               */
/* ------------------------------------------------------------------------- */

function validateOnboard(body: Partial<OnboardTenantRequest>): string | null {
  if (!body.name?.trim()) return 'name is required.';
  if (!/^[0-9]{11}$/.test(body.ruc ?? '')) return 'ruc must contain 11 digits.';
  if (!body.address?.trim()) return 'address is required.';

  const coords = body.coordinates;
  if (
    !coords ||
    typeof coords.latitude !== 'number' ||
    typeof coords.longitude !== 'number' ||
    Math.abs(coords.latitude) > 90 ||
    Math.abs(coords.longitude) > 180
  ) {
    return 'coordinates must be a valid latitude/longitude pair.';
  }

  const rules = body.rules;
  if (
    !rules ||
    !rules.tariff_rules ||
    typeof rules.tariff_rules.period_minutes !== 'number' ||
    typeof rules.tariff_rules.price_per_period !== 'number' ||
    typeof rules.overstay_tolerance_minutes !== 'number' ||
    typeof rules.lock_duration_minutes !== 'number'
  ) {
    return 'rules with tariff_rules, overstay_tolerance_minutes and lock_duration_minutes are required.';
  }

  const admin = body.parkingAdmin;
  if (!admin?.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email.trim())) {
    return 'parkingAdmin.email is required and must be a valid email address.';
  }
  if (!admin.firstName?.trim()) return 'parkingAdmin.firstName is required.';
  if (!admin.lastName?.trim()) return 'parkingAdmin.lastName is required.';
  if (!admin.phone?.trim()) return 'parkingAdmin.phone is required.';

  return null;
}

/** Validates the fields of a `PUT /tenants/{tenantId}` body that are present. */
function validateUpdate(body: Partial<UpdateTenantRequest>): string | null {
  if (body.name !== undefined && !body.name.trim()) return 'name must not be blank.';
  if (body.address !== undefined && !body.address.trim()) return 'address must not be blank.';
  if (body.status !== undefined && body.status !== 'ACTIVE' && body.status !== 'SUSPENDED') {
    return 'status must be ACTIVE or SUSPENDED.';
  }

  const coords = body.coordinates;
  if (
    coords &&
    (typeof coords.latitude !== 'number' ||
      typeof coords.longitude !== 'number' ||
      Math.abs(coords.latitude) > 90 ||
      Math.abs(coords.longitude) > 180)
  ) {
    return 'coordinates must be a valid latitude/longitude pair.';
  }

  const rules = body.rules;
  if (
    rules &&
    (!rules.tariff_rules ||
      typeof rules.tariff_rules.period_minutes !== 'number' ||
      typeof rules.tariff_rules.price_per_period !== 'number' ||
      typeof rules.overstay_tolerance_minutes !== 'number' ||
      typeof rules.lock_duration_minutes !== 'number')
  ) {
    return 'rules with tariff_rules, overstay_tolerance_minutes and lock_duration_minutes are required.';
  }

  return null;
}

function defaultRules(): TenantView['rules'] {
  return {
    tariff_rules: { period_minutes: 60, price_per_period: 4.0 },
    overstay_tolerance_minutes: 15,
    lock_duration_minutes: 10,
    coexistence_rules: [],
  };
}

/* ------------------------------------------------------------------------- */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------- */

function readBody<T>(request: HttpRequest<unknown>): Partial<T> {
  return (request.body ?? {}) as Partial<T>;
}

function tenantIdOf(request: HttpRequest<unknown>): string {
  const match = /\/tenants\/([^/?]+)/.exec(request.url);
  return match?.[1] ?? '';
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

function ok<T>(body: T, status = 200): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status, body }));
}

function failure(status: number, code: string, message: string): Observable<HttpEvent<unknown>> {
  return throwError(() => new HttpErrorResponse({ status, error: { code, message } }));
}

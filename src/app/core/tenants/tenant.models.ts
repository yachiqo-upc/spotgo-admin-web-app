/**
 * Types mirroring the documented REST contract of the Parking Infrastructure
 * bounded context, resource `tenants` (`23-bounded-3.md`, `42-sprint-2.md`).
 *
 * Field names, enums and value casing match the backend one-to-one so the same
 * models work unchanged once `environment.useMockApi` is switched off.
 */

/** `TenantStatus` — `tenants.status` (`23-bounded-3.md`). */
export type TenantStatus = 'ACTIVE' | 'SUSPENDED';

/** `tenants.coordinates` JSONB — verified against the Android client payload. */
export interface GeoCoordinates {
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * `tenants.contact_data` JSONB. The backend stores it as a free-form object;
 * these are the fields the console reads and writes.
 */
export interface ContactData {
  readonly email?: string;
  readonly phone?: string;
  readonly website?: string;
}

/** `tenants.rules.tariff_rules` JSONB — `23-bounded-3.md` database design. */
export interface TariffRules {
  readonly period_minutes: number;
  readonly price_per_period: number;
}

/**
 * `tenants.rules` JSONB: tariffs, overstay tolerance, hold duration,
 * allocation rules and the textual coexistence rules of the facility.
 */
export interface TenantRules {
  readonly tariff_rules: TariffRules;
  readonly overstay_tolerance_minutes?: number;
  readonly lock_duration_minutes?: number;
  readonly allocation_rules?: Record<string, unknown>;
  readonly coexistence_rules?: readonly string[];
}

/** `GET /tenants` and `GET /tenants/{tenantId}` response item. */
export interface TenantView {
  readonly tenantId: string;
  readonly name: string;
  readonly ruc?: string;
  readonly status: TenantStatus;
  readonly address: string;
  readonly coordinates: GeoCoordinates;
  readonly contactData: ContactData;
  readonly rules: TenantRules;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

/** Initial Parking Admin provisioned together with the Tenant (US14). */
export interface ParkingAdminInput {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string;
}

/**
 * `POST /tenants/onboard` request body (US14): the company, its single
 * Parking Facility and the initial Parking Admin, created atomically.
 *
 * NOTE: the documentation describes the operation but not its JSON schema;
 * this shape is built from the documented `Tenant` entity fields and the
 * `Profile` fields (`21-bounded-1.md`). Confirm with the backend team.
 */
export interface OnboardTenantRequest {
  readonly name: string;
  readonly ruc: string;
  readonly address: string;
  readonly coordinates: GeoCoordinates;
  readonly contactData: ContactData;
  readonly rules: TenantRules;
  readonly parkingAdmin: ParkingAdminInput;
}

/**
 * `POST /tenants/onboard` response: the created Tenant plus the identifiers of
 * the provisioned Parking Admin account/profile and the invitation outcome.
 * NOTE: same caveat as the request body — confirm with the backend team.
 */
export interface OnboardTenantResult {
  readonly tenant: TenantView;
  readonly adminAccountId: string;
  readonly adminProfileId: string;
  readonly invitationEmail: string;
  readonly invitationSent: boolean;
}

/** `POST /tenants` request body — Tenant without its Parking Admin. */
export type CreateTenantRequest = Omit<TenantView, 'tenantId' | 'status' | 'createdAt' | 'updatedAt' | 'ruc'>;

/** `PUT /tenants/{tenantId}` request body — full update of a Tenant. */
export type UpdateTenantRequest = CreateTenantRequest & { readonly status: TenantStatus };

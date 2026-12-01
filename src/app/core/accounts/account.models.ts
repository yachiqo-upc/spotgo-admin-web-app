/**
 * Types of the account administration area of the Identity & Access
 * Management bounded context (`22-bounded-2.md`, `42-sprint-2.md`):
 * resources `/accounts` and `/audit-entries`.
 *
 * Enums and field names match the backend one-to-one. `AccountView`,
 * `RoleAssignmentView`, `UserRole` and `AccountStatus` are shared with the
 * authentication area and re-exported here for convenience.
 */
import { AccountStatus, AccountView, RoleAssignmentView, UserRole } from '../auth/auth.models';

export type { AccountStatus, AccountView, RoleAssignmentView, UserRole };

/** Every status an account can hold (`AccountStatus`). */
export const ACCOUNT_STATUSES: readonly AccountStatus[] = [
  'PENDING',
  'ACTIVE',
  'SUSPENDED',
  'LOCKED',
  'INACTIVE',
];

/** Every role an account can hold (`UserRole`). */
export const USER_ROLES: readonly UserRole[] = ['DRIVER', 'PARKING_ADMIN', 'SUPER_ADMIN'];

/** `PATCH /accounts/{accountId}/status` request body. */
export interface ChangeAccountStatusRequest {
  readonly status: AccountStatus;
}

/**
 * `PUT /accounts/{accountId}/role` request body. `tenantId` is mandatory for
 * `PARKING_ADMIN` (one Tenant per Parking Admin) and must be `null`/absent for
 * the platform roles.
 *
 * NOTE: the documentation names the operation but not its JSON schema; this
 * shape is built from the documented `RoleAssignment`. Confirm with backend.
 */
export interface AssignRoleRequest {
  readonly roleType: UserRole;
  readonly tenantId: string | null;
}

/**
 * `POST /accounts/parking-admin` request body (US15): the Parking Admin
 * identity, its profile data and the single Tenant it belongs to.
 *
 * NOTE: schema not published in the documentation — confirm with backend.
 */
export interface ProvisionParkingAdminRequest {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string;
  readonly tenantId: string;
}

/**
 * `POST /accounts/parking-admin` response. The backend emails the setup code
 * to the new admin. `setupCode` is only present in the seeded mock, so the demo
 * can show what the email would contain; the UI renders it only when present.
 *
 * NOTE: response schema not published in the documentation — confirm with backend.
 */
export interface ProvisionParkingAdminResult {
  readonly accountId: string;
  readonly profileId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly roleType: 'PARKING_ADMIN';
  readonly status: AccountStatus;
  readonly invitationSent: boolean;
  readonly setupCode?: string;
}

/** `AuditEntry` (`22-bounded-2.md`). `accountId` is nullable by design. */
export interface AuditEntryView {
  readonly auditId: string;
  readonly accountId: string | null;
  readonly action: string;
  readonly result: string;
  readonly source: string;
  readonly occurredAt: string;
  readonly correlationId: string;
}

/**
 * Page envelope of `GET /audit-entries`.
 *
 * NOTE: the documentation only says "paginated". This follows the Spring Data
 * `Page` shape (0-based `number`) with query params `page`, `size` and the
 * optional `accountId`. Confirm with backend.
 */
export interface Page<T> {
  readonly content: readonly T[];
  readonly number: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

/** Removes the target account UUID appended to administrative action codes. */
export function auditActionCode(action: string): string {
  return action.replace(/ [\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, '');
}

/** Query of `GET /audit-entries`. */
export interface AuditQuery {
  readonly page: number;
  readonly size: number;
  readonly accountId?: string;
  readonly action?: string;
  readonly result?: string;
}

/** Account joined with its role assignment, for the admin tables. */
export interface AccountRow {
  readonly account: AccountView;
  /** `null` while unknown (role request failed) or when the account has none. */
  readonly assignment: RoleAssignmentView | null;
}

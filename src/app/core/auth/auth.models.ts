/**
 * Types mirroring the documented REST contract of the Identity & Access
 * Management bounded context (`22-bounded-2.md`, `42-sprint-2.md`).
 *
 * Field names, enums and value casing match the backend one-to-one so the same
 * models work unchanged once `environment.useMockApi` is switched off.
 */

/** `UserRole` — `22-bounded-2.md` Domain Layer. */
export type UserRole = 'DRIVER' | 'PARKING_ADMIN' | 'SUPER_ADMIN';

/** `AccountStatus` — `22-bounded-2.md` Domain Layer. */
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'INACTIVE';

/** `AssignmentStatus` of a `RoleAssignment`. */
export type AssignmentStatus = 'ACTIVE' | 'INACTIVE';

/** `POST /api/v1/authentication/sign-in` request body. */
export interface SignInRequest {
  readonly email: string;
  readonly password: string;
}

/**
 * `POST /api/v1/authentication/sign-in` and `POST /api/v1/authentication/refresh`
 * response body. `refreshExpiresAt` is an ISO 8601 instant; `role` is echoed by
 * the sign-in operation so clients can pick the right application.
 */
export interface TokenResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly refreshExpiresAt?: string;
  readonly role?: UserRole;
}

/** `POST /api/v1/authentication/refresh` request body. */
export interface RefreshRequest {
  readonly refreshToken: string;
}

/** `GET /api/v1/accounts/me` response. */
export interface AccountView {
  readonly accountId: string;
  readonly email: string;
  readonly status: AccountStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** IAM returns id; the demo fixtures use the UI's accountId field. */
export type AccountResponse = AccountView | (Omit<AccountView, 'accountId'> & { id: string });

export function toAccountView(account: AccountResponse): AccountView {
  return 'accountId' in account ? account : { ...account, accountId: account.id };
}

/** `GET /api/v1/accounts/me/role` response — the active `RoleAssignment`. */
export interface RoleAssignmentView {
  readonly roleType: UserRole;
  /** Required only for `PARKING_ADMIN`; `null` for platform roles. */
  readonly tenantId: string | null;
  readonly status: AssignmentStatus;
  readonly validFrom: string | null;
  readonly validTo: string | null;
}

/** Session held in memory and persisted while the console is open. */
export interface AuthSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly refreshExpiresAt?: string;
  readonly role: UserRole;
  readonly account: AccountView;
}

/** Client-side outcome of a sign-in attempt. */
export type SignInError =
  | 'INVALID_INPUT'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NETWORK';

export type SignInResult =
  | { readonly ok: true; readonly session: AuthSession }
  | { readonly ok: false; readonly error: SignInError };

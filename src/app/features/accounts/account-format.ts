import { ChipTone } from '../../shared/status-chip/status-chip.component';
import { AccountStatus, UserRole, auditActionCode } from '../../core/accounts/account.models';

/** Chip tone of an `AccountStatus`. */
export function accountStatusTone(status: AccountStatus): ChipTone {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'PENDING':
      return 'warning';
    case 'SUSPENDED':
    case 'LOCKED':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Chip tone of an audit `result` (`SUCCESS` / `FAILURE` in the seeded data). */
export function auditResultTone(result: string): ChipTone {
  const value = result.toUpperCase();
  if (value === 'SUCCESS') {
    return 'success';
  }
  return value === 'FAILURE' || value === 'DENIED' ? 'danger' : 'neutral';
}

/** Human label of a `UserRole`. */
export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'PARKING_ADMIN':
      return 'Parking Admin';
    default:
      return 'Driver';
  }
}

const ENDPOINT_ACTION_LABELS = new Map([
  ['patch /api/v1/accounts/{accountid}/status', 'Update account status'],
  ['post /api/v1/accounts/super-admin', 'Invite Super Admin'],
  ['post /api/v1/tenants', 'Create tenant'],
  ['put /api/v1/accounts/{accountid}/role', 'Assign account role'],
]);

const API_ACTION_VERBS: Readonly<Record<string, string>> = {
  post: 'Create',
  put: 'Update',
  patch: 'Update',
  delete: 'Remove',
};

/** Turns audit codes, domain events, and recorded API operations into readable labels. */
export function humanizeAction(action: string): string {
  const code = auditActionCode(action).toLowerCase();
  const knownLabel = ENDPOINT_ACTION_LABELS.get(code);
  if (knownLabel) return knownLabel;

  const endpoint = /^(post|put|patch|delete) \/api\/v\d+\/(.+)$/.exec(code);
  if (endpoint) {
    const [, method, route] = endpoint;
    const description = route.replace(/\{[^}]*\}/g, '').split('/').filter(Boolean)
      .map((segment) => segment.replace(/[-_]+/g, ' ')).join(' · ');
    return `${API_ACTION_VERBS[method]} ${description}`.trim();
  }

  const text = code.replace(/[_.]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Message of an HTTP error: the backend `code` decides, then the status. */
export function accountErrorMessage(err: { status?: number; error?: { code?: string; message?: string } }): string {
  switch (err.error?.code) {
    case 'SELF_MODIFICATION':
      return 'You cannot change your own account. Ask another SuperAdmin to do it.';
    case 'TENANT_INACTIVE':
      return 'The selected Tenant is not active. Activate it first or choose another one.';
    case 'TENANT_NOT_FOUND':
      return 'The selected Tenant no longer exists.';
    case 'DUPLICATE_ACCOUNT':
      return 'An account with this email already exists.';
    default:
      break;
  }

  switch (err.status) {
    case 400:
      return 'The submitted data is incomplete or invalid. Review the highlighted fields.';
    case 401:
    case 403:
      return 'Your session does not allow this operation. Sign in again.';
    case 404:
      return err.error?.message || 'The account no longer exists.';
    case 409:
      return err.error?.message || 'The requested change conflicts with the current account or Tenant.';
    case 503:
      return 'The invitation email could not be sent. No account was created.';
    default:
      return 'The operation could not be completed. Please try again.';
  }
}

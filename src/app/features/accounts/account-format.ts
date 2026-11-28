import { ChipTone } from '../../shared/status-chip/status-chip.component';
import { AccountStatus, UserRole } from '../../core/accounts/account.models';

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

/** Audit actions are `UPPER_SNAKE_CASE` codes: `ACCOUNT_STATUS_CHANGED` → `Account status changed`. */
export function humanizeAction(action: string): string {
  const text = action.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Message of an HTTP error: the backend `code` decides, then the status. */
export function accountErrorMessage(err: { status?: number; error?: { code?: string } }): string {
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
      return 'The account no longer exists.';
    default:
      return 'The operation could not be completed. Please try again.';
  }
}

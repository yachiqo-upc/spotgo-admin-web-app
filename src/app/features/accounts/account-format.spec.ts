import {
  accountErrorMessage,
  accountStatusTone,
  auditResultTone,
  humanizeAction,
  roleLabel,
} from './account-format';

describe('account format helpers', () => {
  describe('accountStatusTone', () => {
    it('maps every documented AccountStatus', () => {
      expect(accountStatusTone('ACTIVE')).toBe('success');
      expect(accountStatusTone('PENDING')).toBe('warning');
      expect(accountStatusTone('SUSPENDED')).toBe('danger');
      expect(accountStatusTone('LOCKED')).toBe('danger');
      expect(accountStatusTone('INACTIVE')).toBe('neutral');
    });
  });

  describe('auditResultTone', () => {
    it('maps SUCCESS to success and failures to danger', () => {
      expect(auditResultTone('SUCCESS')).toBe('success');
      expect(auditResultTone('FAILURE')).toBe('danger');
      expect(auditResultTone('DENIED')).toBe('danger');
    });

    it('is case insensitive and neutral for unknown results', () => {
      expect(auditResultTone('success')).toBe('success');
      expect(auditResultTone('INFO')).toBe('neutral');
    });
  });

  describe('roleLabel', () => {
    it('humanizes every UserRole', () => {
      expect(roleLabel('SUPER_ADMIN')).toBe('Super Admin');
      expect(roleLabel('PARKING_ADMIN')).toBe('Parking Admin');
      expect(roleLabel('DRIVER')).toBe('Driver');
    });
  });

  describe('humanizeAction', () => {
    it('turns UPPER_SNAKE_CASE audit actions into sentences', () => {
      expect(humanizeAction('ACCOUNT_STATUS_CHANGED')).toBe('Account status changed');
      expect(humanizeAction('SIGN_IN')).toBe('Sign in');
    });
  });

  it('shows readable labels for API actions and domain events', () => {
    expect(humanizeAction('POST /api/v1/accounts/super-admin')).toBe('Invite Super Admin');
    expect(humanizeAction('PATCH /api/v1/accounts/{accountId}/status')).toBe('Update account status');
    expect(humanizeAction('PUT /api/v1/parking-spots/{spotId}/operational-status'))
      .toBe('Update parking spots · operational status');
    expect(humanizeAction('ROLE_ASSIGNMENT_CHANGE a5f01552-6f34-412d-b60c-b21797eca840'))
      .toBe('Role assignment change');
    expect(humanizeAction('parking.configuration.updated')).toBe('Parking configuration updated');
  });

  describe('accountErrorMessage', () => {
    it('prefers the backend error code over the HTTP status', () => {
      expect(accountErrorMessage({ status: 500, error: { code: 'SELF_MODIFICATION' } })).toContain(
        'your own account',
      );
      expect(accountErrorMessage({ status: 404, error: { code: 'DUPLICATE_ACCOUNT' } })).toContain(
        'already exists',
      );
    });

    it('translates the documented Tenant error codes', () => {
      expect(accountErrorMessage({ error: { code: 'TENANT_INACTIVE' } })).toContain('not active');
      expect(accountErrorMessage({ error: { code: 'TENANT_NOT_FOUND' } })).toContain(
        'no longer exists',
      );
    });

    it('shows the backend reason when a conflict has a message and no code', () => {
      expect(accountErrorMessage({
        status: 409,
        error: { message: 'Email is already registered.' },
      })).toBe('Email is already registered.');
    });

    it('falls back to the HTTP status when there is no known code', () => {
      expect(accountErrorMessage({ status: 400 })).toContain('incomplete or invalid');
      expect(accountErrorMessage({ status: 401 })).toContain('Sign in again');
      expect(accountErrorMessage({ status: 403 })).toContain('Sign in again');
      expect(accountErrorMessage({ status: 404 })).toContain('no longer exists');
      expect(accountErrorMessage({ status: 500 })).toContain('could not be completed');
      expect(accountErrorMessage({})).toContain('could not be completed');
    });
  });
});

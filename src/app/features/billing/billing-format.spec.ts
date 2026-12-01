import { PlanSnapshot, SubscriptionPlan } from '../../core/billing/billing.models';
import {
  billingErrorMessage,
  documentStatusTone,
  documentTypeLabel,
  enumLabel,
  formatMoney,
  humanizeKey,
  monthsLabel,
  planLabel,
  planMonthly,
  snapshotMonthly,
  snapshotTotal,
  subscriptionStatusTone,
} from './billing-format';

/** Catalog plan used across the money tests: S/ 30 app + S/ 1 per spot. */
const PLAN: SubscriptionPlan = {
  code: 'MONTHLY',
  billing_period_months: 1,
  app_usage_price: 30,
  price_per_iot_device: 1,
};

/** The same plan as stored inside a subscription, billing 100 Parking Spots. */
const SNAPSHOT: PlanSnapshot = {
  ...PLAN,
  parking_spot_count: 100,
};

describe('billing format helpers', () => {
  describe('formatMoney', () => {
    it('formats soles with two decimals and thousands separators', () => {
      expect(formatMoney(1234.5)).toBe('S/. 1,234.50');
      expect(formatMoney(0)).toBe('S/. 0.00');
    });

    it('falls back to the ISO code for currencies other than PEN', () => {
      expect(formatMoney(45.5, 'USD')).toBe('USD 45.50');
    });
  });

  describe('subscriptionStatusTone', () => {
    it('maps every documented SubscriptionStatus', () => {
      expect(subscriptionStatusTone('ACTIVE')).toBe('success');
      expect(subscriptionStatusTone('PAUSED')).toBe('warning');
      expect(subscriptionStatusTone('PAST_DUE')).toBe('danger');
      expect(subscriptionStatusTone('EXPIRED')).toBe('neutral');
      expect(subscriptionStatusTone('CANCELLED')).toBe('neutral');
    });
  });

  describe('documentStatusTone', () => {
    it('maps ISSUED to success and VOID to neutral', () => {
      expect(documentStatusTone('ISSUED')).toBe('success');
      expect(documentStatusTone('VOID')).toBe('neutral');
    });
  });

  describe('labels', () => {
    it('humanizes UPPER_SNAKE_CASE enum values', () => {
      expect(enumLabel('PAST_DUE')).toBe('Past due');
      expect(enumLabel('ELECTRONIC_INVOICE')).toBe('Electronic invoice');
      expect(planLabel('QUARTERLY')).toBe('Quarterly');
    });

    it('labels both documented document types', () => {
      expect(documentTypeLabel('ELECTRONIC_INVOICE')).toBe('Electronic invoice');
      expect(documentTypeLabel('ELECTRONIC_RECEIPT')).toBe('Electronic receipt');
    });

    it('pluralizes the billing period', () => {
      expect(monthsLabel(1)).toBe('1 month');
      expect(monthsLabel(3)).toBe('3 months');
    });

    it('turns camelCase and snake_case tax keys into labels', () => {
      expect(humanizeKey('taxId')).toBe('Tax id');
      expect(humanizeKey('razon_social')).toBe('Razon social');
      expect(humanizeKey('phone-number')).toBe('Phone number');
    });
  });

  describe('plan money', () => {
    it('adds the app usage price to every billed Parking Spot', () => {
      expect(snapshotMonthly(SNAPSHOT)).toBe(130);
      expect(planMonthly(PLAN, 100)).toBe(130);
      expect(planMonthly(PLAN, 0)).toBe(30);
    });

    it('multiplies the monthly price by the billing period', () => {
      expect(snapshotTotal(SNAPSHOT)).toBe(130);
      expect(snapshotTotal({ ...SNAPSHOT, billing_period_months: 3 })).toBe(390);
    });

    it('rounds floating point noise to two decimals', () => {
      expect(planMonthly({ ...PLAN, price_per_iot_device: 0.1 }, 3)).toBe(30.3);
    });
  });

  describe('billingErrorMessage', () => {
    it('prefers the backend error code over the HTTP status', () => {
      expect(billingErrorMessage({ status: 500, error: { code: 'PLAN_NOT_FOUND' } })).toContain(
        'plan no longer exists',
      );
    });

    it('falls back to the HTTP status when there is no known code', () => {
      expect(billingErrorMessage({ status: 400 })).toContain('spot count is invalid');
      expect(billingErrorMessage({ status: 401 })).toContain('Sign in again');
      expect(billingErrorMessage({ status: 403 })).toContain('Sign in again');
      expect(billingErrorMessage({ status: 404 })).toContain('no longer exists');
      expect(billingErrorMessage({ status: 500 })).toContain('could not be completed');
      expect(billingErrorMessage({})).toContain('could not be completed');
    });
  });
});

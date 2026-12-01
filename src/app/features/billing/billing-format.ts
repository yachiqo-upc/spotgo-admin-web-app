import { formatNumber } from '@angular/common';
import { ChipTone } from '../../shared/status-chip/status-chip.component';
import {
  BillingDocumentStatus,
  BillingDocumentType,
  PlanSnapshot,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../core/billing/billing.models';

/** Display the configured currency as used in the administration console. */
export function currencyLabel(currency: string): string {
  return currency === 'PEN' ? 'S/.' : currency;
}

export function formatMoney(amount: number, currency = 'PEN', locale = 'en-US'): string {
  return `${currencyLabel(currency)} ${formatNumber(amount, locale, '1.2-2')}`;
}

/** Chip tone of a `SubscriptionStatus`. */
export function subscriptionStatusTone(status: SubscriptionStatus): ChipTone {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'PAUSED':
      return 'warning';
    case 'PAST_DUE':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Chip tone of a `BillingDocumentStatus`. */
export function documentStatusTone(status: BillingDocumentStatus): ChipTone {
  return status === 'ISSUED' ? 'success' : 'neutral';
}

/** `PAST_DUE` → `Past due`. Works for any `UPPER_SNAKE_CASE` enum value. */
export function enumLabel(value: string): string {
  const text = value.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Human label of a `BillingDocumentType`. */
export function documentTypeLabel(type: BillingDocumentType): string {
  return type === 'ELECTRONIC_INVOICE' ? 'Electronic invoice' : 'Electronic receipt';
}

/** Plan codes are `UPPER_CASE` words: `QUARTERLY` → `Quarterly`. */
export function planLabel(code: string): string {
  return enumLabel(code);
}

/** `1` → `1 month`, `3` → `3 months`. */
export function monthsLabel(months: number): string {
  return months === 1 ? '1 month' : `${months} months`;
}

/** Monthly price of a plan snapshot: app usage plus every billed Parking Spot. */
export function snapshotMonthly(plan: PlanSnapshot): number {
  return round2(plan.app_usage_price + plan.price_per_iot_device * plan.parking_spot_count);
}

/** Price of the whole billing period of a plan snapshot. */
export function snapshotTotal(plan: PlanSnapshot): number {
  return round2(snapshotMonthly(plan) * plan.billing_period_months);
}

/** Monthly price of a catalog plan for a given number of spots. */
export function planMonthly(plan: SubscriptionPlan, spots: number): number {
  return round2(plan.app_usage_price + plan.price_per_iot_device * spots);
}

/** `taxId` → `Tax id`: labels for the free-form `taxData` entries. */
export function humanizeKey(key: string): string {
  const text = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Message of an HTTP error: the backend `code` decides, then the status. */
export function billingErrorMessage(err: { status?: number; error?: { code?: string } }): string {
  if (err.error?.code === 'PLAN_NOT_FOUND') {
    return 'The selected plan no longer exists. Reload the page and try again.';
  }

  switch (err.status) {
    case 400:
      return 'The spot count is invalid. Enter a whole number between 0 and 10000.';
    case 401:
    case 403:
      return 'Your session does not allow this operation. Sign in again.';
    case 404:
      return 'The requested resource no longer exists.';
    default:
      return 'The operation could not be completed. Please try again.';
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

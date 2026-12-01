/**
 * Types of the B2B billing area (Payments, Subscriptions and Documents bounded
 * contexts — `24-bounded-4.md`, `25-bounded-5.md`, `42-sprint-2.md`).
 *
 * The console only *consults* billing (US22): nothing here is created or
 * modified from the web app. Enums, field names and value casing follow the
 * backend contract one-to-one; the plan fields keep the documented snake_case
 * names (`billing_period_months`, `app_usage_price`, …).
 *
 * Money amounts are plain numbers in Peruvian soles (PEN).
 */

/** `SubscriptionStatus`. */
export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'PAST_DUE' | 'CANCELLED';

/** `BillingDocumentStatus`. */
export type BillingDocumentStatus = 'ISSUED' | 'VOID';

/** Document types of the Documents bounded context. */
export type BillingDocumentType = 'ELECTRONIC_RECEIPT' | 'ELECTRONIC_INVOICE';

/** Every subscription status, in the order the filters list them. */
export const SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = [
  'ACTIVE',
  'PAUSED',
  'PAST_DUE',
  'EXPIRED',
  'CANCELLED',
];

/** Every billing document status. */
export const BILLING_DOCUMENT_STATUSES: readonly BillingDocumentStatus[] = ['ISSUED', 'VOID'];

/** Every billing document type. */
export const BILLING_DOCUMENT_TYPES: readonly BillingDocumentType[] = [
  'ELECTRONIC_INVOICE',
  'ELECTRONIC_RECEIPT',
];

/**
 * Plan of the catalog (`GET /subscriptions/plans`).
 *
 * Prices are monthly: the Tenant pays `app_usage_price` for the app (S/ 30)
 * plus `price_per_iot_device` for every registered Parking Spot (S/ 1), for
 * each month of the `billing_period_months` the plan covers.
 *
 * NOTE: the documentation lists the plan fields with a trailing "…"; only the
 * four fields below are relied upon. Confirm the rest with backend.
 */
export interface SubscriptionPlan {
  readonly code: string;
  readonly billing_period_months: number;
  readonly app_usage_price: number;
  readonly price_per_iot_device: number;
}

export type DriverPlanCode = 'DRIVER_MONTHLY' | 'DRIVER_ANNUAL';

export interface DriverSubscriptionPlan {
  readonly code: DriverPlanCode;
  readonly billing_period_months: number;
  readonly price: number;
  readonly discount_percent: number;
}

export interface DriverPlanPrices {
  readonly price: number;
  readonly discountPercent: number;
}

/**
 * Snapshot of the plan stored inside a subscription: the catalog fields at
 * the moment of purchase plus the number of Parking Spots that were billed.
 * Later catalog changes never alter an existing subscription.
 */
export interface PlanSnapshot extends SubscriptionPlan {
  readonly parking_spot_count: number;
}

/** `GET /subscriptions` item. */
export interface SubscriptionView {
  readonly subscriptionId: string;
  readonly paymentId: string;
  readonly tenantId: string;
  readonly plan: PlanSnapshot;
  readonly startAt: string;
  readonly endAt: string | null;
  readonly periodEndAt?: string;
  readonly status: SubscriptionStatus;
}

/**
 * Free-form fiscal data of a document (`taxData`). The documentation does not
 * fix its keys, so the UI renders whatever entries come back.
 */
export type TaxData = Readonly<Record<string, string | number | boolean | null>>;

/** `GET /billing-documents` item. */
export interface BillingDocumentView {
  readonly documentId: string;
  readonly paymentId: string;
  readonly documentType: BillingDocumentType;
  readonly documentNumber: string;
  readonly series: string;
  readonly legalName: string;
  readonly taxData: TaxData;
  readonly issuedAt: string;
  readonly status: BillingDocumentStatus;
}

/**
 * `GET /outstanding-balances` item: an amount a Tenant still owes.
 *
 * NOTE: the entity is named in the documentation but its schema is not
 * published. This shape is an assumption — confirm with backend.
 */
export interface OutstandingBalanceView {
  readonly balanceId: string;
  readonly tenantId: string;
  readonly chargeId: string;
  readonly amount: number;
  readonly status: 'OPEN' | 'REGULARIZED';
  readonly dueAt: string;
}

/**
 * `GET /subscriptions/plans/{code}/quote` response.
 *
 * NOTE: request parameter and response schema are not published. Assumed:
 * query `parkingSpotCount`, and the breakdown below. Confirm with backend.
 */
export interface PlanQuote {
  readonly planCode: string;
  readonly billingPeriodMonths: number;
  readonly parkingSpotCount: number;
  readonly appUsagePrice: number;
  readonly pricePerIotDevice: number;
  /** `appUsagePrice + pricePerIotDevice × parkingSpotCount`. */
  readonly monthlyAmount: number;
  /** `monthlyAmount × billingPeriodMonths`. */
  readonly totalAmount: number;
  readonly currency: string;
}

/**
 * `GET /parking-zones` item. Only used to describe a Tenant's facility while
 * quoting. NOTE: schema and `tenantId` filter are assumptions.
 */
export interface ParkingZoneView {
  readonly zoneId: string;
  readonly tenantId: string;
  readonly name: string;
}

/**
 * `GET /parking-spots` item; its count is what the quote bills.
 * NOTE: schema and `tenantId` filter are assumptions.
 */
export interface ParkingSpotView {
  readonly spotId: string;
  readonly zoneId: string;
  readonly code: string;
}

export interface BillingSummary {
  readonly currency: string;
  readonly approvedPayments: number;
  readonly completedRefunds: number;
  readonly netCollections: number;
  readonly outstandingBalances: number;
}

export const TENANT_MONTHLY_PLAN_CODE = 'TENANT_MONTHLY';

export interface TenantPlanPrices {
  readonly appUsagePrice: number;
  readonly pricePerSpot: number;
}

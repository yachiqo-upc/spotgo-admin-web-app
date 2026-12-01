import { HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { MOCK_ROUTES } from '../api/mock-api.interceptor';
import { failure, fixtureId, guardedBySuperAdmin, ok } from '../api/mock-http';
import {
  BillingDocumentView,
  BillingSummary,
  DriverPlanPrices,
  DriverSubscriptionPlan,
  OutstandingBalanceView,
  ParkingSpotView,
  ParkingZoneView,
  PlanQuote,
  PlanSnapshot,
  SubscriptionPlan,
  SubscriptionView,
  TENANT_MONTHLY_PLAN_CODE,
  TenantPlanPrices,
} from './billing.models';

/** Resource groups of `fixtureId`, so every mock id is unique and readable. */
const GROUP = { subscription: 2, payment: 3, document: 4, balance: 5, zone: 6, spot: 7 } as const;

/** Seeded Tenants of `tenants.mock.ts` (ids are fixed fixtures). */
const MIRAFLORES = '00000000-0000-4000-8000-000000000101';
const SAN_ISIDRO = '00000000-0000-4000-8000-000000000102';
const CALLAO = '00000000-0000-4000-8000-000000000103';

/** Price list: S/ 30 per month for the app + S/ 1 per month for every Parking Spot. */
const APP_USAGE_PRICE = 30;
const PRICE_PER_IOT_DEVICE = 1;
const CURRENCY = 'PEN';
/** Peruvian IGV, only used to split the seeded document totals. */
const IGV_RATE = 0.18;

/** Plan codes and periods are seeded assumptions; only the prices come from the docs. */
let tenantPlan = catalogPlan(TENANT_MONTHLY_PLAN_CODE, 1);
const driverPlans: DriverSubscriptionPlan[] = [
  { code: 'DRIVER_MONTHLY', billing_period_months: 1, price: 15, discount_percent: 10 },
  { code: 'DRIVER_ANNUAL', billing_period_months: 12, price: 160, discount_percent: 15 },
];

const HISTORICAL_PLANS: readonly SubscriptionPlan[] = [
  catalogPlan('MONTHLY', 1),
  catalogPlan('QUARTERLY', 3),
  catalogPlan('ANNUAL', 12),
];

/** Parking facility of each seeded Tenant: zones and total spots. Other Tenants have none yet. */
const FACILITIES: Readonly<Record<string, { zones: readonly string[]; spots: number }>> = {
  [MIRAFLORES]: { zones: ['Level 1', 'Level 2', 'Level 3'], spots: 24 },
  [SAN_ISIDRO]: { zones: ['North', 'Central', 'South'], spots: 18 },
  [CALLAO]: { zones: ['Dock A', 'Dock B'], spots: 12 },
};

/**
 * Seeded subscriptions (read-only in query mode). Each one embeds the plan
 * snapshot it was bought with; `parking_spot_count` is the billed spots.
 */
const SUBSCRIPTIONS: readonly SubscriptionView[] = [
  subscription(1, 1, MIRAFLORES, 'QUARTERLY', 20, '2026-01-20', '2026-04-20', 'EXPIRED'),
  subscription(2, 2, MIRAFLORES, 'ANNUAL', 24, '2026-04-20', '2027-04-20', 'ACTIVE'),
  subscription(3, 3, SAN_ISIDRO, 'QUARTERLY', 18, '2026-09-11', '2026-12-11', 'ACTIVE'),
  subscription(4, 4, SAN_ISIDRO, 'MONTHLY', 16, '2026-02-11', '2026-03-11', 'CANCELLED'),
  subscription(5, 5, CALLAO, 'MONTHLY', 12, '2026-05-02', '2026-06-02', 'PAST_DUE'),
  subscription(6, 6, CALLAO, 'MONTHLY', 12, '2026-04-02', '2026-05-02', 'PAUSED'),
];

/** Electronic documents. `paymentId` links each one to its subscription (and thus Tenant). */
const DOCUMENTS: readonly BillingDocumentView[] = [
  billingDocument(1, 1, 'ELECTRONIC_INVOICE', 'F001', '000001', 'Miraflores Central Parking S.A.C.', '20512345678', 'Av. Larco 1234, Miraflores, Lima', 150, '2026-01-20T10:05:00.000Z', 'ISSUED'),
  billingDocument(2, 2, 'ELECTRONIC_INVOICE', 'F001', '000002', 'Miraflores Central Parking S.A.C.', '20512345678', 'Av. Larco 1234, Miraflores, Lima', 648, '2026-04-20T09:40:00.000Z', 'ISSUED'),
  billingDocument(3, 3, 'ELECTRONIC_INVOICE', 'F001', '000003', 'San Isidro Business Park S.A.C.', '20601234567', 'Av. Javier Prado Este 4500, San Isidro, Lima', 144, '2026-09-11T14:10:00.000Z', 'ISSUED'),
  billingDocument(4, 4, 'ELECTRONIC_RECEIPT', 'B001', '000001', 'San Isidro Business Park S.A.C.', '20601234567', 'Av. Javier Prado Este 4500, San Isidro, Lima', 46, '2026-02-11T16:00:00.000Z', 'VOID'),
  billingDocument(5, 6, 'ELECTRONIC_RECEIPT', 'B001', '000002', 'Callao Harbor Garage S.A.C.', '20456789012', 'Av. Naciones Unidas 500, Callao', 42, '2026-04-02T11:30:00.000Z', 'ISSUED'),
];

/** Amounts still owed: the PAST_DUE subscription of the suspended Tenant. */
const BALANCES: readonly OutstandingBalanceView[] = [
  {
    balanceId: fixtureId(GROUP.balance, 1),
    tenantId: CALLAO,
    chargeId: fixtureId(GROUP.balance, 2),
    amount: monthlyAmount(12),
    status: 'OPEN',
    dueAt: '2026-06-02T00:00:00.000Z',
  },
];

let registered = false;

/**
 * Registers the B2B billing routes of the documented REST contract into the
 * mock API registry. Idempotent, so it is safe to call from `app.config.ts`.
 *
 * Every route is SUPER_ADMIN only. More
 * specific patterns come before the generic ones.
 */
export function registerBillingMocks(): void {
  if (!environment.useMockApi || registered) {
    return;
  }
  registered = true;

  MOCK_ROUTES.push(
    {
      method: 'PUT',
      pattern: /\/subscriptions\/plans\/DRIVER_(MONTHLY|ANNUAL)$/,
      handle: (request) => guardedBySuperAdmin(request, () => {
        const index = driverPlans.findIndex((plan) => request.url.endsWith('/' + plan.code));
        const { price, discountPercent } = (request.body ?? {}) as Partial<DriverPlanPrices>;
        if (typeof price !== 'number' || !/^\d+(?:\.\d{1,2})?$/.test(String(price)) ||
            price < 0.01 || price > 9_999_999_999.99 || typeof discountPercent !== 'number' ||
            !Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) {
          return failure(400, 'VALIDATION_ERROR', 'The plan prices are invalid.');
        }
        const updated = { ...driverPlans[index], price, discount_percent: discountPercent };
        driverPlans[index] = updated;
        return ok<DriverSubscriptionPlan>(updated);
      }),
    },
    {
      method: 'PUT',
      pattern: /\/subscriptions\/plans\/TENANT_MONTHLY$/,
      handle: (request) => guardedBySuperAdmin(request, () => {
        const { appUsagePrice, pricePerSpot } = (request.body ?? {}) as Partial<TenantPlanPrices>;
        if (typeof appUsagePrice !== 'number' || typeof pricePerSpot !== 'number' ||
            !/^\d+(?:\.\d{1,2})?$/.test(String(appUsagePrice)) ||
            !/^\d+(?:\.\d{1,2})?$/.test(String(pricePerSpot)) ||
            appUsagePrice < 0.01 || pricePerSpot < 0 ||
            appUsagePrice + pricePerSpot * 10000 > 9_999_999_999.99) {
          return failure(400, 'VALIDATION_ERROR', 'The plan prices are invalid.');
        }
        tenantPlan = { ...tenantPlan, app_usage_price: appUsagePrice, price_per_iot_device: pricePerSpot };
        return ok<SubscriptionPlan>(tenantPlan);
      }),
    },
    {
      method: 'GET',
      pattern: /\/billing-summary$/,
      handle: (r) => guardedBySuperAdmin(r, () => {
        const approvedPayments = DOCUMENTS.filter((document) => document.status === 'ISSUED')
          .reduce((total, document) => total + Number(document.taxData['total']), 0);
        return ok<BillingSummary>({
          currency: CURRENCY,
          approvedPayments,
          completedRefunds: 0,
          netCollections: approvedPayments,
          outstandingBalances: BALANCES.reduce((total, balance) => total + balance.amount, 0),
        });
      }),
    },
    {
      method: 'GET',
      pattern: /\/subscriptions\/plans\/[^/]+\/estimate$/,
      handle: (r) => guardedBySuperAdmin(r, () => quotePlan(r)),
    },
    {
      method: 'GET',
      pattern: /\/subscriptions\/plans$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok([...driverPlans, tenantPlan])),
    },
    {
      method: 'GET',
      pattern: /\/subscriptions$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok<SubscriptionView[]>([...SUBSCRIPTIONS])),
    },
    {
      method: 'GET',
      pattern: /\/billing-documents\/all$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok<BillingDocumentView[]>([...DOCUMENTS])),
    },
    {
      method: 'GET',
      pattern: /\/outstanding-balances$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok<OutstandingBalanceView[]>([...BALANCES])),
    },
    {
      method: 'GET',
      pattern: /\/parking-zones$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok<ParkingZoneView[]>(zonesOf(r.params.get('tenantId')))),
    },
    {
      method: 'GET',
      pattern: /\/parking-spots$/,
      handle: (r) => guardedBySuperAdmin(r, () => ok<ParkingSpotView[]>(spotsOf(r.params.get('zoneId')))),
    },
  );
}

/* ------------------------------------------------------------------------- */
/* Handlers                                                                  */
/* ------------------------------------------------------------------------- */

function quotePlan(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const code = decodeURIComponent(/\/plans\/([^/?]+)\/estimate/.exec(request.url)?.[1] ?? '');
  const plan = tenantPlan;
  if (code !== plan.code) {
    return failure(404, 'PLAN_NOT_FOUND', 'The plan does not exist.');
  }

  const raw = request.params.get('parkingSpotCount');
  const spots = raw === null || raw.trim() === '' ? Number.NaN : Number(raw);
  if (!Number.isInteger(spots) || spots < 0 || spots > 10000) {
    return failure(400, 'VALIDATION_ERROR', 'parkingSpotCount must be an integer between 0 and 10000.');
  }

  const monthly = round2(plan.app_usage_price + plan.price_per_iot_device * spots);
  return ok<PlanQuote>({
    planCode: plan.code,
    billingPeriodMonths: plan.billing_period_months,
    parkingSpotCount: spots,
    appUsagePrice: plan.app_usage_price,
    pricePerIotDevice: plan.price_per_iot_device,
    monthlyAmount: monthly,
    totalAmount: round2(monthly * plan.billing_period_months),
    currency: CURRENCY,
  });
}

/* ------------------------------------------------------------------------- */
/* Seed builders                                                             */
/* ------------------------------------------------------------------------- */

function catalogPlan(code: string, months: number): SubscriptionPlan {
  return {
    code,
    billing_period_months: months,
    app_usage_price: APP_USAGE_PRICE,
    price_per_iot_device: PRICE_PER_IOT_DEVICE,
  };
}

function subscription(
  n: number,
  paymentN: number,
  tenantId: string,
  planCode: string,
  parkingSpotCount: number,
  start: string,
  end: string,
  status: SubscriptionView['status'],
): SubscriptionView {
  const plan = HISTORICAL_PLANS.find((entry) => entry.code === planCode) as SubscriptionPlan;
  const snapshot: PlanSnapshot = { ...plan, parking_spot_count: parkingSpotCount };
  return {
    subscriptionId: fixtureId(GROUP.subscription, n),
    paymentId: fixtureId(GROUP.payment, paymentN),
    tenantId,
    plan: snapshot,
    startAt: `${start}T00:00:00.000Z`,
    endAt: `${end}T00:00:00.000Z`,
    status,
  };
}

function billingDocument(
  n: number,
  paymentN: number,
  documentType: BillingDocumentView['documentType'],
  series: string,
  documentNumber: string,
  legalName: string,
  taxId: string,
  fiscalAddress: string,
  total: number,
  issuedAt: string,
  status: BillingDocumentView['status'],
): BillingDocumentView {
  const subtotal = round2(total / (1 + IGV_RATE));
  return {
    documentId: fixtureId(GROUP.document, n),
    paymentId: fixtureId(GROUP.payment, paymentN),
    documentType,
    documentNumber,
    series,
    legalName,
    taxData: {
      taxIdType: 'RUC',
      taxId,
      fiscalAddress,
      subtotal,
      igv: round2(total - subtotal),
      total,
      currency: CURRENCY,
    },
    issuedAt,
    status,
  };
}

/** Monthly price of the app plus `spots` Parking Spots. */
function monthlyAmount(spots: number): number {
  return round2(APP_USAGE_PRICE + PRICE_PER_IOT_DEVICE * spots);
}

function zonesOf(tenantId: string | null): ParkingZoneView[] {
  return Object.entries(FACILITIES)
    .filter(([id]) => !tenantId || id === tenantId)
    .flatMap(([id, facility]) =>
      facility.zones.map((name, index) => ({
        zoneId: fixtureId(GROUP.zone, tenantNumber(id) * 10 + index + 1),
        tenantId: id,
        name,
      })),
    );
}

function spotsOf(zoneId: string | null): ParkingSpotView[] {
  return Object.entries(FACILITIES)
    .flatMap(([id, facility]) => {
      const perZone = Math.ceil(facility.spots / facility.zones.length);
      return Array.from({ length: facility.spots }, (_, index): ParkingSpotView => {
        const zoneIndex = Math.floor(index / perZone);
        return {
          spotId: fixtureId(GROUP.spot, tenantNumber(id) * 1000 + index + 1),
          zoneId: fixtureId(GROUP.zone, tenantNumber(id) * 10 + zoneIndex + 1),
          code: `${facility.zones[zoneIndex].charAt(0)}${zoneIndex + 1}-${String((index % perZone) + 1).padStart(2, '0')}`,
        };
      });
    })
    .filter((spot) => spot.zoneId === zoneId);
}

/** Trailing number of a seeded Tenant id (`…0101` → 101). */
function tenantNumber(tenantId: string): number {
  return Number.parseInt(tenantId.slice(-6), 10);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

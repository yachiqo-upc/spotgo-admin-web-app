import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  BillingDocumentView,
  BillingSummary,
  DriverPlanCode,
  DriverPlanPrices,
  DriverSubscriptionPlan,
  OutstandingBalanceView,
  ParkingSpotView,
  ParkingZoneView,
  PlanQuote,
  SubscriptionPlan,
  SubscriptionView,
  TENANT_MONTHLY_PLAN_CODE,
  TenantPlanPrices,
} from './billing.models';

/**
 * Data access for the B2B billing resources of the documented REST contract
 * for the SuperAdmin console.
 *
 * Every call goes through `HttpClient`; with `environment.useMockApi = true`
 * the interceptor answers from the seeded data, with `false` the very same
 * requests hit the real API. No caller changes.
 */
@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiBaseUrl;

  /** `GET /subscriptions` — subscriptions of every Tenant, each with its plan snapshot. */
  listSubscriptions(): Observable<SubscriptionView[]> {
    return this.http.get<(Omit<SubscriptionView, 'tenantId'> & { tenantId: string | null })[]>(
      `${this.api}/subscriptions`,
    ).pipe(map((rows) => rows.filter((row): row is SubscriptionView => row.tenantId !== null)));
  }

  listPlans(): Observable<(SubscriptionPlan | DriverSubscriptionPlan)[]> {
    return this.http.get<(SubscriptionPlan | DriverSubscriptionPlan)[]>(`${this.api}/subscriptions/plans`);
  }

  updateDriverPlanPrices(code: DriverPlanCode, prices: DriverPlanPrices): Observable<DriverSubscriptionPlan> {
    return this.http.put<DriverSubscriptionPlan>(`${this.api}/subscriptions/plans/${code}`, prices);
  }

  updateTenantPlanPrices(prices: TenantPlanPrices): Observable<SubscriptionPlan> {
    return this.http.put<SubscriptionPlan>(`${this.api}/subscriptions/plans/${TENANT_MONTHLY_PLAN_CODE}`, prices);
  }

  /**
   * `GET /subscriptions/plans/{code}/estimate?parkingSpotCount=` — price of a
   * plan for a given number of Parking Spots using the configured monthly prices.
   */
  quote(planCode: string, parkingSpotCount: number): Observable<PlanQuote> {
    const params = new HttpParams().set('parkingSpotCount', parkingSpotCount);
    return this.http.get<PlanQuote>(
      `${this.api}/subscriptions/plans/${encodeURIComponent(planCode)}/estimate`,
      { params },
    );
  }

  getSummary(): Observable<BillingSummary> {
    return this.http.get<BillingSummary>(`${this.api}/billing-summary`);
  }

  /** `GET /billing-documents` — electronic invoices and receipts. */
  listBillingDocuments(): Observable<BillingDocumentView[]> {
    return this.http.get<BillingDocumentView[]>(`${this.api}/billing-documents/all`);
  }

  /** `GET /outstanding-balances` — open driver charges by Tenant. */
  listOutstandingBalances(): Observable<OutstandingBalanceView[]> {
    return this.http.get<OutstandingBalanceView[]>(`${this.api}/outstanding-balances`)
      .pipe(map((balances) => balances.filter((balance) => balance.status === 'OPEN')));
  }

  /** `GET /parking-zones[?tenantId]` — zones of a Tenant's facility. */
  listParkingZones(tenantId: string): Observable<ParkingZoneView[]> {
    const params = new HttpParams().set('tenantId', tenantId);
    return this.http.get<ParkingZoneView[]>(`${this.api}/parking-zones`, { params });
  }

  /** Counts registered Parking Spots across the Tenant's zones. */
  getFacilityCounts(tenantId: string): Observable<{ zones: number; spots: number }> {
    return this.listParkingZones(tenantId).pipe(
      switchMap((zones) => {
        if (zones.length === 0) return of({ zones: 0, spots: 0 });
        return forkJoin(zones.map(({ zoneId }) =>
          this.http.get<ParkingSpotView[]>(`${this.api}/parking-spots`, { params: { zoneId } }),
        )).pipe(map((spots) => ({ zones: zones.length, spots: spots.flat().length })));
      }),
    );
  }
}

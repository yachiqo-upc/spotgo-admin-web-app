import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  BillingDocumentView,
  OutstandingBalanceView,
  ParkingSpotView,
  ParkingZoneView,
  PlanQuote,
  SubscriptionPlan,
  SubscriptionView,
} from './billing.models';

/**
 * Data access for the B2B billing resources of the documented REST contract
 * (SUPER_ADMIN, query mode only: every call is a `GET`).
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
    return this.http.get<SubscriptionView[]>(`${this.api}/subscriptions`);
  }

  /** `GET /subscriptions/plans` — catalog of plans. */
  listPlans(): Observable<SubscriptionPlan[]> {
    return this.http.get<SubscriptionPlan[]>(`${this.api}/subscriptions/plans`);
  }

  /**
   * `GET /subscriptions/plans/{code}/quote?parkingSpotCount=` — price of a
   * plan for a given number of Parking Spots (S/ 30 app + S/ 1 per spot, per month).
   */
  quote(planCode: string, parkingSpotCount: number): Observable<PlanQuote> {
    const params = new HttpParams().set('parkingSpotCount', parkingSpotCount);
    return this.http.get<PlanQuote>(
      `${this.api}/subscriptions/plans/${encodeURIComponent(planCode)}/quote`,
      { params },
    );
  }

  /** `GET /billing-documents` — electronic invoices and receipts. */
  listBillingDocuments(): Observable<BillingDocumentView[]> {
    return this.http.get<BillingDocumentView[]>(`${this.api}/billing-documents`);
  }

  /** `GET /outstanding-balances` — amounts Tenants still owe. */
  listOutstandingBalances(): Observable<OutstandingBalanceView[]> {
    return this.http.get<OutstandingBalanceView[]>(`${this.api}/outstanding-balances`);
  }

  /** `GET /parking-zones[?tenantId]` — zones of a Tenant's facility. */
  listParkingZones(tenantId: string): Observable<ParkingZoneView[]> {
    const params = new HttpParams().set('tenantId', tenantId);
    return this.http.get<ParkingZoneView[]>(`${this.api}/parking-zones`, { params });
  }

  /** `GET /parking-spots[?tenantId]` — Parking Spots of a Tenant's facility (what a quote bills). */
  listParkingSpots(tenantId: string): Observable<ParkingSpotView[]> {
    const params = new HttpParams().set('tenantId', tenantId);
    return this.http.get<ParkingSpotView[]>(`${this.api}/parking-spots`, { params });
  }
}

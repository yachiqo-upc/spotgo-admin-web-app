import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CreateTenantRequest,
  OnboardTenantRequest,
  OnboardTenantResult,
  TenantStatus,
  TenantView,
  UpdateTenantRequest,
} from './tenant.models';

/**
 * Data access for the `tenants` resource of the documented REST contract.
 *
 * Every call goes through `HttpClient`; with `environment.useMockApi = true`
 * the interceptor answers from the seeded data, with `false` the very same
 * requests hit the real API. No caller changes.
 */
@Injectable({ providedIn: 'root' })
export class TenantsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tenants`;

  /** `GET /tenants` — every B2B client visible to the SuperAdmin. */
  list(): Observable<TenantView[]> {
    return this.http.get<TenantView[]>(this.base);
  }

  /** `GET /tenants/{tenantId}` — a single Tenant. */
  get(tenantId: string): Observable<TenantView> {
    return this.http.get<TenantView>(`${this.base}/${tenantId}`);
  }

  /**
   * `POST /tenants/onboard` — US14: creates the Tenant, its single Parking
   * Facility and the initial Parking Admin account/profile atomically, then
   * sends the access invitation by email.
   */
  onboard(request: OnboardTenantRequest): Observable<OnboardTenantResult> {
    if (environment.useMockApi) {
      return this.http.post<OnboardTenantResult>(`${this.base}/onboard`, request);
    }
    const { parkingAdmin, ...tenant } = request;
    type OnboardResponse = {
      tenant: TenantView;
      parkingAdmin: { id: string; email: string };
      profile: { id: string };
    };
    return this.http.post<OnboardResponse>(`${this.base}/onboard`, { tenant, parkingAdmin }).pipe(
      map((result) => ({
        tenant: result.tenant,
        adminAccountId: result.parkingAdmin.id,
        adminProfileId: result.profile.id,
        invitationEmail: result.parkingAdmin.email,
        invitationSent: true,
      })),
    );
  }

  /** `POST /tenants` — creates the Tenant without a Parking Admin. */
  create(request: CreateTenantRequest): Observable<TenantView> {
    return this.http.post<TenantView>(this.base, request);
  }

  /** `PUT /tenants/{tenantId}` — updates an existing Tenant. */
  update(tenantId: string, request: UpdateTenantRequest): Observable<TenantView> {
    return this.http.put<TenantView>(`${this.base}/${tenantId}`, request);
  }

  /**
   * Activates or suspends a Tenant (US14 follow-up). The contract only exposes
   * `PUT /tenants/{tenantId}`, so the status change is a full update that
   * resends the current data with the new `status`.
   */
  changeStatus(tenant: TenantView, status: TenantStatus): Observable<TenantView> {
    return this.update(tenant.tenantId, {
      name: tenant.name,
      address: tenant.address,
      coordinates: tenant.coordinates,
      contactData: tenant.contactData,
      rules: tenant.rules,
      status,
    });
  }
}

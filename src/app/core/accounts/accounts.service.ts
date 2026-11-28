import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  AccountRow,
  AccountStatus,
  AccountView,
  AssignRoleRequest,
  AuditEntryView,
  AuditQuery,
  ChangeAccountStatusRequest,
  Page,
  ProvisionParkingAdminRequest,
  ProvisionParkingAdminResult,
  RoleAssignmentView,
} from './account.models';

/**
 * Data access for the `/accounts` and `/audit-entries` resources of the
 * documented REST contract (SUPER_ADMIN only).
 *
 * Every call goes through `HttpClient`; with `environment.useMockApi = true`
 * the interceptor answers from the seeded data, with `false` the very same
 * requests hit the real API. No caller changes.
 */
@Injectable({ providedIn: 'root' })
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly accountsBase = `${environment.apiBaseUrl}/accounts`;
  private readonly auditBase = `${environment.apiBaseUrl}/audit-entries`;

  /** `GET /accounts` — every account visible to the SuperAdmin. */
  list(): Observable<AccountView[]> {
    return this.http.get<AccountView[]>(this.accountsBase);
  }

  /** `GET /accounts/{accountId}` — a single account. */
  get(accountId: string): Observable<AccountView> {
    return this.http.get<AccountView>(`${this.accountsBase}/${accountId}`);
  }

  /** `GET /accounts/{accountId}/role` — the account's single role assignment. */
  getRole(accountId: string): Observable<RoleAssignmentView> {
    return this.http.get<RoleAssignmentView>(`${this.accountsBase}/${accountId}/role`);
  }

  /**
   * `GET /accounts` plus one `GET /accounts/{id}/role` per account.
   *
   * The documented list returns plain `Account`s (no role), so the roles are
   * resolved in parallel. A failing role request degrades to `assignment: null`
   * for that row instead of failing the whole table.
   */
  listWithRoles(): Observable<AccountRow[]> {
    return this.list().pipe(
      switchMap((accounts) =>
        accounts.length === 0
          ? of<AccountRow[]>([])
          : forkJoin(
              accounts.map((account) =>
                this.getRole(account.accountId).pipe(
                  catchError(() => of<RoleAssignmentView | null>(null)),
                  map((assignment): AccountRow => ({ account, assignment })),
                ),
              ),
            ),
      ),
    );
  }

  /**
   * `PATCH /accounts/{accountId}/status`. Any status other than ACTIVE revokes
   * the account's active sessions (`22-bounded-2.md`).
   */
  changeStatus(accountId: string, status: AccountStatus): Observable<AccountView> {
    const body: ChangeAccountStatusRequest = { status };
    return this.http.patch<AccountView>(`${this.accountsBase}/${accountId}/status`, body);
  }

  /** `PUT /accounts/{accountId}/role` — assigns the role (and Tenant) of an account. */
  assignRole(accountId: string, request: AssignRoleRequest): Observable<RoleAssignmentView> {
    return this.http.put<RoleAssignmentView>(`${this.accountsBase}/${accountId}/role`, request);
  }

  /**
   * `POST /accounts/parking-admin` — US15: creates the PARKING_ADMIN account,
   * its role assignment and profile, bound to one Tenant, and emails the setup
   * code.
   */
  provisionParkingAdmin(
    request: ProvisionParkingAdminRequest,
  ): Observable<ProvisionParkingAdminResult> {
    return this.http.post<ProvisionParkingAdminResult>(`${this.accountsBase}/parking-admin`, request);
  }

  /** `GET /audit-entries?page&size[&accountId]` — paginated audit trail. */
  listAudit(query: AuditQuery): Observable<Page<AuditEntryView>> {
    let params = new HttpParams().set('page', query.page).set('size', query.size);
    if (query.accountId) {
      params = params.set('accountId', query.accountId);
    }
    return this.http.get<Page<AuditEntryView>>(this.auditBase, { params });
  }
}

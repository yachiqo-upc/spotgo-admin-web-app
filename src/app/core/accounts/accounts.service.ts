import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, EMPTY, catchError, expand, forkJoin, map, of, reduce, switchMap } from 'rxjs';

import { AccountResponse, toAccountView } from '../auth/auth.models';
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
    const loadPage = (page: number) =>
      this.http.get<Page<AccountResponse> | AccountResponse[]>(this.accountsBase, {
        params: { page, size: 100 },
      });
    return loadPage(0).pipe(
      expand((page) =>
        !Array.isArray(page) && page.number + 1 < page.totalPages
          ? loadPage(page.number + 1)
          : EMPTY,
      ),
      reduce((accounts, page) => {
        accounts.push(...(Array.isArray(page) ? page : page.content).map(toAccountView));
        return accounts;
      }, [] as AccountView[]),
    );
  }

  /** `GET /accounts/{accountId}` — a single account. */
  get(accountId: string): Observable<AccountView> {
    return this.http.get<AccountResponse>(`${this.accountsBase}/${accountId}`).pipe(map(toAccountView));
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
    return this.http.patch<AccountResponse>(`${this.accountsBase}/${accountId}/status`, body).pipe(map(toAccountView));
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
    type ProvisionResponse = {
      account: AccountResponse;
      roleAssignment: RoleAssignmentView;
      profile: { id: string };
    };
    return this.http
      .post<ProvisionParkingAdminResult | ProvisionResponse>(`${this.accountsBase}/parking-admin`, request)
      .pipe(map((result) => {
        if (!('account' in result)) return result;
        const account = toAccountView(result.account);
        return {
          accountId: account.accountId,
          email: account.email,
          status: account.status,
          profileId: result.profile.id,
          tenantId: result.roleAssignment.tenantId ?? request.tenantId,
          roleType: 'PARKING_ADMIN',
          invitationSent: true,
        };
      }));
  }

  inviteSuperAdmin(email: string): Observable<AccountView> {
    return this.http.post<AccountResponse>(`${this.accountsBase}/super-admin`, { email })
      .pipe(map(toAccountView));
  }

  listAuditActions(): Observable<string[]> {
    return this.http.get<string[]>(`${this.auditBase}/actions`);
  }

  /** Paginated audit trail with optional filters. */
  listAudit(query: AuditQuery): Observable<Page<AuditEntryView>> {
    let params = new HttpParams().set('page', query.page).set('size', query.size);
    if (query.accountId) {
      params = params.set('accountId', query.accountId);
    }
    if (query.action) params = params.set('action', query.action);
    if (query.result) params = params.set('result', query.result);
    type AuditResponse = AuditEntryView | (Omit<AuditEntryView, 'auditId'> & { id: string });
    return this.http.get<Page<AuditResponse>>(this.auditBase, { params }).pipe(
      map((page) => ({
        ...page,
        content: page.content.map((entry) =>
          'auditId' in entry ? entry : { ...entry, auditId: entry.id },
        ),
      })),
    );
  }
}

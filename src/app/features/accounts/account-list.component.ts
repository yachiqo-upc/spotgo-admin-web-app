import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import {
  ACCOUNT_STATUSES,
  AccountRow,
  AccountStatus,
  USER_ROLES,
  UserRole,
} from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { accountStatusTone, roleLabel } from './account-format';

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'ALL' | AccountStatus;

/**
 * Accounts list (US15 console side): every account with its role, Tenant and
 * status, searchable by email/ID and filterable by role and status.
 */
@Component({
  selector: 'app-account-list',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    StatusChipComponent,
  ],
  templateUrl: './account-list.component.html',
  styleUrl: './account-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountListComponent implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly tenantsService = inject(TenantsService);

  readonly rows = signal<AccountRow[]>([]);
  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly query = signal('');
  readonly roleFilter = signal<RoleFilter>('ALL');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly roles = USER_ROLES;
  readonly statuses = ACCOUNT_STATUSES;
  readonly roleLabel = roleLabel;
  readonly statusTone = accountStatusTone;

  readonly displayedColumns: readonly string[] = [
    'email',
    'role',
    'tenant',
    'status',
    'updatedAt',
    'actions',
  ];

  private readonly tenantNames = computed(
    () => new Map(this.tenants().map((tenant) => [tenant.tenantId, tenant.name] as const)),
  );

  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();

    return this.rows().filter((row) => {
      if (status !== 'ALL' && row.account.status !== status) {
        return false;
      }
      if (role !== 'ALL' && row.assignment?.roleType !== role) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        row.account.email.toLowerCase().includes(query) ||
        row.account.accountId.toLowerCase().includes(query)
      );
    });
  });

  ngOnInit(): void {
    forkJoin({
      rows: this.accountsService.listWithRoles(),
      // The tenant names are a nicety: the table still works without them.
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
    }).subscribe({
      next: ({ rows, tenants }) => {
        this.rows.set(rows);
        this.tenants.set(tenants);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('The account list could not be loaded. Please try again.');
        this.loading.set(false);
      },
    });
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.ngOnInit();
  }

  onQueryChange(value: string): void {
    this.query.set(value);
  }

  onRoleFilterChange(value: string): void {
    this.roleFilter.set(value as RoleFilter);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as StatusFilter);
  }

  tenantOf(row: AccountRow): string {
    const tenantId = row.assignment?.tenantId;
    return tenantId ? (this.tenantNames().get(tenantId) ?? tenantId) : '—';
  }
}

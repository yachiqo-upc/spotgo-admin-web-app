import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { environment } from '../../../environments/environment';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { PagedTableComponent } from '../../shared/table-pagination/paged-table.component';

import {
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
import { InviteSuperAdminComponent } from './invite-super-admin.component';
import { AccountProvisionComponent } from './account-provision.component';

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'ALL' | AccountStatus;

const ROLE_ORDER: Record<UserRole, number> = { SUPER_ADMIN: 0, PARKING_ADMIN: 1, DRIVER: 2 };
const STATUS_ORDER: readonly AccountStatus[] = ['ACTIVE', 'PENDING', 'SUSPENDED', 'LOCKED', 'INACTIVE'];
const BY_NAME = new Intl.Collator(undefined, { sensitivity: 'base' });

/**
 * Accounts list (US15 console side): every account with its role, Tenant and
 * status, searchable by email/ID and filterable by role and status.
 */
@Component({
  selector: 'app-account-list',
  standalone: true,
  imports: [
    TranslatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    PagedTableComponent,
    StatusChipComponent,
  ],
  templateUrl: './account-list.component.html',
  styleUrl: './account-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountListComponent implements OnInit {
  readonly canInviteSuperAdmin = !environment.useMockApi;

  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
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
  readonly statuses = STATUS_ORDER;
  readonly roleLabel = roleLabel;
  readonly statusTone = accountStatusTone;

  readonly displayedColumns: readonly string[] = [
    'email',
    'role',
    'tenant',
    'status',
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
    }).sort((left, right) => this.compareRows(left, right));
  });

  private compareRows(left: AccountRow, right: AccountRow): number {
    const leftRole = left.assignment?.roleType;
    const rightRole = right.assignment?.roleType;
    const roleOrder = (leftRole ? ROLE_ORDER[leftRole] : 3) - (rightRole ? ROLE_ORDER[rightRole] : 3);
    if (roleOrder !== 0) return roleOrder;

    if (leftRole === 'PARKING_ADMIN') {
      const leftTenant = left.assignment?.tenantId;
      const rightTenant = right.assignment?.tenantId;
      if (leftTenant !== rightTenant) {
        if (!leftTenant) return 1;
        if (!rightTenant) return -1;
        return BY_NAME.compare(this.tenantOf(left), this.tenantOf(right)) ||
          BY_NAME.compare(leftTenant, rightTenant);
      }
    }

    return STATUS_ORDER.indexOf(left.account.status) - STATUS_ORDER.indexOf(right.account.status)
      || BY_NAME.compare(left.account.email, right.account.email);
  }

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

  openParkingAdminProvision(): void {
    const ref = this.dialog.open<AccountProvisionComponent, void, 'open-account'>(AccountProvisionComponent, {
      autoFocus: 'dialog',
      width: '640px',
      maxWidth: 'calc(100vw - 32px)',
    });
    const provision = ref.componentInstance;
    ref.afterClosed().subscribe((action) => {
      if (action !== 'open-account' && provision.hasProvisioned()) this.reload();
    });
  }

  openSuperAdminInvitation(): void {
    const ref = this.dialog.open<InviteSuperAdminComponent, void, boolean>(InviteSuperAdminComponent, {
      width: '480px',
      maxWidth: 'calc(100vw - 32px)',
    });
    const invitation = ref.componentInstance;
    ref.afterClosed().subscribe((openAccount) => {
      const account = invitation.created();
      if (!account) return;
      if (openAccount) {
        void this.router.navigate(['/accounts', account.accountId]);
      } else {
        this.reload();
      }
    });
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

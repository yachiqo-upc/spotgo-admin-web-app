import { LanguageService } from '../../core/i18n/language.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import {
  AccountStatus,
  AccountView,
  AssignRoleRequest,
  AuditEntryView,
  RoleAssignmentView,
} from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { AuthService } from '../../core/auth/auth.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import {
  AccountRoleDialogComponent,
  AccountRoleDialogData,
} from './account-role-dialog.component';
import {
  AccountStatusDialogComponent,
  AccountStatusDialogData,
} from './account-status-dialog.component';
import {
  accountErrorMessage,
  accountStatusTone,
  auditResultTone,
  humanizeAction,
  roleLabel,
} from './account-format';

/** Number of audit entries previewed in the detail page. */
const RECENT_ACTIVITY_SIZE = 5;

/**
 * Detail of one account: identity, status, its single role assignment and its
 * latest audit entries, with the actions to change its status and role.
 *
 * A SuperAdmin cannot change their own status or role (the backend rejects it
 * too), so those actions are disabled on the signed-in account.
 */
@Component({
  selector: 'app-account-detail',
  standalone: true,
  imports: [
    TranslatePipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    StatusChipComponent,
  ],
  templateUrl: './account-detail.component.html',
  styleUrl: './account-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountDetailComponent implements OnInit {
  private readonly i18n = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly accountsService = inject(AccountsService);
  private readonly tenantsService = inject(TenantsService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly account = signal<AccountView | null>(null);
  readonly assignment = signal<RoleAssignmentView | null>(null);
  readonly tenants = signal<TenantView[]>([]);
  /** `null` when the audit preview could not be loaded. */
  readonly activity = signal<readonly AuditEntryView[] | null>(null);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly roleLabel = roleLabel;
  readonly statusTone = accountStatusTone;
  readonly resultTone = auditResultTone;
  readonly humanize = humanizeAction;

  /** True when the page shows the account of the signed-in SuperAdmin. */
  readonly isSelf = computed(() => {
    const account = this.account();
    return account !== null && account.accountId === this.auth.session()?.account.accountId;
  });

  readonly tenantName = computed(() => {
    const tenantId = this.assignment()?.tenantId;
    if (!tenantId) {
      return null;
    }
    return this.tenants().find((tenant) => tenant.tenantId === tenantId)?.name ?? tenantId;
  });

  private accountId = '';

  ngOnInit(): void {
    this.accountId = this.route.snapshot.paramMap.get('accountId') ?? '';
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.fetch().subscribe({
      next: (data) => {
        this.apply(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('The account could not be loaded. It may not exist.');
        this.loading.set(false);
      },
    });
  }

  openStatusDialog(): void {
    const account = this.account();
    if (!account || this.busy() || this.isSelf()) {
      return;
    }

    this.dialog
      .open<AccountStatusDialogComponent, AccountStatusDialogData, AccountStatus | undefined>(
        AccountStatusDialogComponent,
        { data: { email: account.email, current: account.status }, autoFocus: false },
      )
      .afterClosed()
      .subscribe((status) => {
        if (status) {
          this.applyStatus(account, status);
        }
      });
  }

  openRoleDialog(): void {
    const account = this.account();
    if (!account || this.busy() || this.isSelf()) {
      return;
    }

    const current = this.assignment();
    this.dialog
      .open<AccountRoleDialogComponent, AccountRoleDialogData, AssignRoleRequest | undefined>(
        AccountRoleDialogComponent,
        {
          data: {
            email: account.email,
            currentRole: current?.roleType ?? null,
            currentTenantId: current?.tenantId ?? null,
            tenants: this.tenants().filter((tenant) => tenant.status === 'ACTIVE'),
          },
          autoFocus: false,
        },
      )
      .afterClosed()
      .subscribe((request) => {
        if (request) {
          this.applyRole(account, request);
        }
      });
  }

  private applyStatus(account: AccountView, status: AccountStatus): void {
    this.busy.set(true);
    this.accountsService.changeStatus(account.accountId, status).subscribe({
      next: (updated) => {
        this.account.set(updated);
        this.finish(this.i18n.translate('{name} is now {status}.', { name: updated.email, status: this.i18n.translate(updated.status) }));
      },
      error: (err: { status?: number; error?: { code?: string; message?: string } }) => this.fail(err),
    });
  }

  private applyRole(account: AccountView, request: AssignRoleRequest): void {
    this.busy.set(true);
    this.accountsService.assignRole(account.accountId, request).subscribe({
      next: (assignment) => {
        this.assignment.set(assignment);
        this.finish(this.i18n.translate('Role of {name} set to {role}.', { name: account.email, role: this.i18n.translate(roleLabel(assignment.roleType)) }));
      },
      error: (err: { status?: number; error?: { code?: string; message?: string } }) => this.fail(err),
    });
  }

  /** Re-reads the account and its activity after a change, then confirms to the user. */
  private finish(message: string): void {
    this.fetch().subscribe({
      next: (data) => {
        this.apply(data);
        this.done(message);
      },
      // The change itself succeeded; only the refresh failed, so still confirm it.
      error: () => this.done(message),
    });
  }

  private done(message: string): void {
    this.busy.set(false);
    this.snackBar.open(message, this.i18n.translate('Dismiss'), { duration: 4000, panelClass: 'spotgo-toast--success' });
  }

  private fail(err: { status?: number; error?: { code?: string; message?: string } }): void {
    this.busy.set(false);
    this.snackBar.open(this.i18n.translate(accountErrorMessage(err)), this.i18n.translate('Dismiss'), { duration: 6000, panelClass: 'spotgo-toast--error' });
  }

  private fetch() {
    return forkJoin({
      account: this.accountsService.get(this.accountId),
      assignment: this.accountsService
        .getRole(this.accountId)
        .pipe(catchError(() => of<RoleAssignmentView | null>(null))),
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
      activity: this.accountsService
        .listAudit({ page: 0, size: RECENT_ACTIVITY_SIZE, accountId: this.accountId })
        .pipe(catchError(() => of(null))),
    });
  }

  private apply(data: {
    account: AccountView;
    assignment: RoleAssignmentView | null;
    tenants: TenantView[];
    activity: { content: readonly AuditEntryView[] } | null;
  }): void {
    this.account.set(data.account);
    this.assignment.set(data.assignment);
    this.tenants.set(data.tenants);
    this.activity.set(data.activity ? data.activity.content : null);
  }
}

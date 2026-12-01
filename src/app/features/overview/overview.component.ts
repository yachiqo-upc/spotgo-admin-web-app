import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';
import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AccountsService } from '../../core/accounts/accounts.service';
import { AccountRow, AuditEntryView, Page } from '../../core/accounts/account.models';
import { BillingService } from '../../core/billing/billing.service';
import { BillingSummary, SubscriptionView } from '../../core/billing/billing.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { TenantView } from '../../core/tenants/tenant.models';

import { TenantOnboardComponent } from '../tenants/tenant-onboard.component';

import { formatMoney } from '../billing/billing-format';

/** One headline figure inside a KPI group, already formatted for display. */
interface KpiTile {
  readonly label: string;
  readonly value: string;
  readonly timestamp?: string;
}

/** Section of the business snapshot (tenants, accounts, subscriptions, …). */
interface KpiGroup {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly link: string;
  readonly tiles: readonly KpiTile[];
}

/** Result of the single `forkJoin` that feeds the snapshot. */
interface OverviewData {
  readonly tenants: readonly TenantView[];
  readonly accounts: readonly AccountRow[];
  readonly subscriptions: readonly SubscriptionView[];
  readonly audit: Page<AuditEntryView>;
  readonly auditFailures: number;
  readonly auditSuccesses: number;
  readonly billing: BillingSummary | null;
}

/**
 * Landing page of the administration console. It confirms the shell, the
 * routing and the visual identity, and shows a business snapshot of the
 * platform (tenants, accounts, subscriptions and audit activity) computed
 * from the same documented REST resources the feature modules use.
 */
@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [TranslatePipe, RouterLink, MatButtonModule, MatCardModule, MatDialogModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewComponent implements OnInit {
  private readonly language = inject(LanguageService);
  private readonly dialog = inject(MatDialog);
  private readonly tenantsService = inject(TenantsService);
  private readonly accountsService = inject(AccountsService);
  private readonly billingService = inject(BillingService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly data = signal<OverviewData | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly money = (amount: number, currency: string): string =>
    formatMoney(amount, currency, this.language.language());

  readonly billing = computed(() => this.data()?.billing ?? null);

  /** Snapshot groups derived from the loaded data; empty until it arrives. */
  readonly groups = computed<readonly KpiGroup[]>(() => {
    const data = this.data();
    if (data === null) {
      return [];
    }

    const { tenants, accounts, subscriptions, audit, auditFailures, auditSuccesses } = data;
    const latestAuditEntry = audit.content[0];
    const activeSubscriptionTenants = new Set(
      subscriptions.filter((subscription) => subscription.status === 'ACTIVE')
        .map((subscription) => subscription.tenantId),
    );

    return [
      {
        id: 'tenants',
        title: 'Tenants',
        icon: 'business',
        link: '/tenants',
        tiles: [
          { label: 'Total', value: String(tenants.length) },
          {
            label: 'Active',
            value: String(tenants.filter((tenant) => tenant.status === 'ACTIVE').length),
          },
          {
            label: 'Suspended',
            value: String(tenants.filter((tenant) => tenant.status === 'SUSPENDED').length),
          },
          {
            label: 'With active subscription',
            value: String(tenants.filter((tenant) => activeSubscriptionTenants.has(tenant.tenantId)).length),
          },
        ],
      },
      {
        id: 'accounts',
        title: 'Accounts',
        icon: 'group',
        link: '/accounts',
        tiles: [
          {
            label: 'Parking Admins',
            value: String(
              accounts.filter((row) => row.assignment?.roleType === 'PARKING_ADMIN').length,
            ),
          },
          {
            label: 'Drivers',
            value: String(accounts.filter((row) => row.assignment?.roleType === 'DRIVER').length),
          },
          {
            label: 'SuperAdmins',
            value: String(
              accounts.filter((row) => row.assignment?.roleType === 'SUPER_ADMIN').length,
            ),
          },
          {
            label: 'Pending accounts',
            value: String(accounts.filter((row) => row.account.status === 'PENDING').length),
          },
        ],
      },
      {
        id: 'subscriptions',
        title: 'Subscriptions',
        icon: 'autorenew',
        link: '/billing/subscriptions',
        tiles: [
          {
            label: 'Active subscriptions',
            value: String(subscriptions.filter((sub) => sub.status === 'ACTIVE').length),
          },
          {
            label: 'Past due',
            value: String(subscriptions.filter((sub) => sub.status === 'PAST_DUE').length),
          },
          {
            label: 'Cancelled',
            value: String(subscriptions.filter((subscription) => subscription.status === 'CANCELLED').length),
          },
          { label: 'Total', value: String(subscriptions.length) },
        ],
      },
      {
        id: 'activity',
        title: 'Activity',
        icon: 'history',
        link: '/audit',
        tiles: [
          { label: 'Audit entries', value: String(audit.totalElements) },
          { label: 'Successful entries', value: String(auditSuccesses) },
          { label: 'Failed audit entries', value: String(auditFailures) },
          {
            label: 'Latest entry',
            timestamp: latestAuditEntry?.occurredAt,
            value: latestAuditEntry ? formatDate(latestAuditEntry.occurredAt, this.language.language() === 'es-419' ? 'd MMM, HH:mm' : 'MMM d, HH:mm', this.language.language()) : '—',
          },
        ],
      },
    ];
  });

  openClientRegistration(): void {
    this.dialog.open(TenantOnboardComponent, {
      width: '800px',
      maxWidth: 'calc(100vw - 32px)',
    });
  }

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  private load(): void {
    forkJoin({
      tenants: this.tenantsService.list(),
      accounts: this.accountsService.listWithRoles(),
      subscriptions: this.billingService.listSubscriptions(),
      audit: this.accountsService.listAudit({ page: 0, size: 1 }),
      auditFailures: this.accountsService.listAudit({ page: 0, size: 1, result: 'FAILURE' })
        .pipe(map((page) => page.totalElements)),
      auditSuccesses: this.accountsService.listAudit({ page: 0, size: 1, result: 'SUCCESS' })
        .pipe(map((page) => page.totalElements)),
      billing: this.billingService.getSummary().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The overview could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}

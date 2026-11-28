import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DestroyRef } from '@angular/core';
import { forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AccountsService } from '../../core/accounts/accounts.service';
import { AccountRow, AuditEntryView, Page } from '../../core/accounts/account.models';
import { BillingService } from '../../core/billing/billing.service';
import { SubscriptionView } from '../../core/billing/billing.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { TenantView } from '../../core/tenants/tenant.models';

/** One headline figure inside a KPI group, already formatted for display. */
interface KpiTile {
  readonly label: string;
  readonly value: string;
}

/** Section of the business snapshot (tenants, accounts, subscriptions, …). */
interface KpiGroup {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly tiles: readonly KpiTile[];
}

/** Result of the single `forkJoin` that feeds the snapshot. */
interface OverviewData {
  readonly tenants: readonly TenantView[];
  readonly accounts: readonly AccountRow[];
  readonly subscriptions: readonly SubscriptionView[];
  readonly audit: Page<AuditEntryView>;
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
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewComponent implements OnInit {
  private readonly tenantsService = inject(TenantsService);
  private readonly accountsService = inject(AccountsService);
  private readonly billingService = inject(BillingService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly data = signal<OverviewData | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Snapshot groups derived from the loaded data; empty until it arrives. */
  readonly groups = computed<readonly KpiGroup[]>(() => {
    const data = this.data();
    if (data === null) {
      return [];
    }

    const { tenants, accounts, subscriptions, audit } = data;

    return [
      {
        id: 'tenants',
        title: 'Tenants',
        icon: 'business',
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
        ],
      },
      {
        id: 'accounts',
        title: 'Accounts',
        icon: 'group',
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
            label: 'Pending invitations',
            value: String(accounts.filter((row) => row.account.status === 'PENDING').length),
          },
        ],
      },
      {
        id: 'subscriptions',
        title: 'Subscriptions',
        icon: 'autorenew',
        tiles: [
          {
            label: 'Active',
            value: String(subscriptions.filter((sub) => sub.status === 'ACTIVE').length),
          },
          {
            label: 'Past due',
            value: String(subscriptions.filter((sub) => sub.status === 'PAST_DUE').length),
          },
          { label: 'Total', value: String(subscriptions.length) },
        ],
      },
      {
        id: 'activity',
        title: 'Activity',
        icon: 'history',
        tiles: [
          { label: 'Audit entries', value: String(audit.totalElements) },
          {
            label: 'Failed sign-ins',
            value: String(
              audit.content.filter(
                (entry) => entry.action === 'SIGN_IN' && entry.result === 'FAILURE',
              ).length,
            ),
          },
        ],
      },
    ];
  });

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
      // One page holds the whole seeded trail; `totalElements` is the real count.
      audit: this.accountsService.listAudit({ page: 0, size: 100 }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The platform snapshot could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}

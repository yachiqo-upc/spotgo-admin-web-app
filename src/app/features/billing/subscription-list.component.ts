import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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

import { PagedTableComponent } from '../../shared/table-pagination/paged-table.component';

import {
  SUBSCRIPTION_STATUSES,
  SubscriptionStatus,
  SubscriptionView,
} from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import {
  enumLabel,
  formatMoney,
  planLabel,
  snapshotMonthly,
  snapshotTotal,
  subscriptionStatusTone,
} from './billing-format';

type StatusFilter = 'ALL' | SubscriptionStatus;

/**
 * Subscriptions per Tenant (US22): each row shows the plan snapshot the Tenant
 * was billed with, its period and its status. Searchable by Tenant, plan or ID
 * and filterable by status. Read-only.
 */
@Component({
  selector: 'app-subscription-list',
  standalone: true,
  imports: [
    TranslatePipe,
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
    PagedTableComponent,
    StatusChipComponent,
  ],
  templateUrl: './subscription-list.component.html',
  styleUrls: ['./billing-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionListComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly tenantsService = inject(TenantsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly subscriptions = signal<SubscriptionView[]>([]);
  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly query = signal('');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly statuses = SUBSCRIPTION_STATUSES;
  readonly statusLabel = enumLabel;
  readonly statusTone = subscriptionStatusTone;
  readonly planLabel = planLabel;
  readonly money = formatMoney;
  readonly monthly = snapshotMonthly;
  readonly total = snapshotTotal;

  readonly displayedColumns: readonly string[] = [
    'tenant',
    'plan',
    'spots',
    'monthly',
    'total',
    'period',
    'status',
  ];

  private readonly tenantNames = computed(
    () => new Map(this.tenants().map((tenant) => [tenant.tenantId, tenant.name] as const)),
  );

  /** Newest subscriptions first, narrowed by the search box and the status filter. */
  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const status = this.statusFilter();
    const names = this.tenantNames();

    return this.subscriptions()
      .filter((subscription) => {
        if (status !== 'ALL' && subscription.status !== status) {
          return false;
        }
        if (!query) {
          return true;
        }
        return (
          (names.get(subscription.tenantId) ?? '').toLowerCase().includes(query) ||
          subscription.tenantId.toLowerCase().includes(query) ||
          subscription.subscriptionId.toLowerCase().includes(query) ||
          subscription.plan.code.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => b.startAt.localeCompare(a.startAt));
  });

  /** Headline figures over every subscription, regardless of the filters. */
  readonly summary = computed(() => {
    const all = this.subscriptions();
    const active = all.filter((subscription) => subscription.status === 'ACTIVE');
    return {
      activeCount: active.length,
      monthlyRecurring: active.reduce((sum, item) => sum + snapshotMonthly(item.plan), 0),
      pastDueCount: all.filter((subscription) => subscription.status === 'PAST_DUE').length,
    };
  });

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  onQueryChange(value: string): void {
    this.query.set(value);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as StatusFilter);
  }

  tenantName(subscription: SubscriptionView): string {
    return this.tenantNames().get(subscription.tenantId) ?? 'Unknown tenant';
  }

  private load(): void {
    forkJoin({
      subscriptions: this.billing.listSubscriptions(),
      // Tenant names are a nicety: the table still works without them.
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ subscriptions, tenants }) => {
          this.subscriptions.set(subscriptions);
          this.tenants.set(tenants);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The subscriptions could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}

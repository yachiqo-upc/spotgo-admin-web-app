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
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';

import { OutstandingBalanceView } from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { ChipTone, StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { formatMoney } from './billing-format';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Aging of a balance relative to its due date. */
interface Aging {
  readonly label: string;
  readonly tone: ChipTone;
}

/**
 * Summary of the amounts Tenants still owe (US22): headline figures plus one
 * row per balance, oldest first, with how overdue each one is. Read-only.
 */
@Component({
  selector: 'app-balance-list',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    StatusChipComponent,
  ],
  templateUrl: './balance-list.component.html',
  styleUrls: ['./billing-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BalanceListComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly tenantsService = inject(TenantsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly balances = signal<OutstandingBalanceView[]>([]);
  private readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly money = formatMoney;

  readonly displayedColumns: readonly string[] = ['tenant', 'subscription', 'amount', 'dueAt', 'aging'];

  /** Reference instant for the aging of this view, fixed per load. */
  private now = Date.now();

  private readonly tenantNames = computed(
    () => new Map(this.tenants().map((tenant) => [tenant.tenantId, tenant.name] as const)),
  );

  /** Oldest due date first: the most overdue balance is the first row. */
  readonly sorted = computed(() =>
    [...this.balances()].sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
  );

  /** Headline figures. Amounts are summed in the currency of the first balance. */
  readonly summary = computed(() => {
    const all = this.balances();
    return {
      total: all.reduce((sum, balance) => sum + balance.amount, 0),
      currency: all[0]?.currency ?? 'PEN',
      tenantCount: new Set(all.map((balance) => balance.tenantId)).size,
      overdueCount: all.filter((balance) => this.daysPastDue(balance) > 0).length,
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

  tenantName(balance: OutstandingBalanceView): string {
    return this.tenantNames().get(balance.tenantId) ?? 'Unknown tenant';
  }

  aging(balance: OutstandingBalanceView): Aging {
    const days = this.daysPastDue(balance);
    if (days > 0) {
      return { label: days === 1 ? 'Overdue 1 day' : `Overdue ${days} days`, tone: 'danger' };
    }
    if (days === 0) {
      // The due date is today: it has arrived but less than a full day has passed.
      return { label: 'Due today', tone: 'warning' };
    }
    return { label: 'Not due yet', tone: 'neutral' };
  }

  /**
   * Whole days elapsed since the due date: `> 0` overdue, `0` due today,
   * `< 0` not yet due. Shared by the aging chip and the overdue counter, so
   * both always agree.
   */
  private daysPastDue(balance: OutstandingBalanceView): number {
    return Math.floor((this.now - Date.parse(balance.dueAt)) / DAY_MS);
  }

  private load(): void {
    this.now = Date.now();
    forkJoin({
      balances: this.billing.listOutstandingBalances(),
      // Tenant names are a nicety: the table still works without them.
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ balances, tenants }) => {
          this.balances.set(balances);
          this.tenants.set(tenants);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The outstanding balances could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}

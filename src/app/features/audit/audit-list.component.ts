import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { AccountView, AuditEntryView } from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { auditResultTone, humanizeAction } from '../accounts/account-format';

/** Sentinel of the "all accounts" option (an empty `accountId` means no filter). */
const ALL_ACCOUNTS = '';

/**
 * Audit trail (`GET /audit-entries`): paginated by the server and filterable by
 * account. The filter lives in the URL (`/audit?accountId=…`), so the account
 * detail page can deep-link here and a filtered view can be shared or reloaded.
 *
 * Entries without an account are attempts without an authenticated identity.
 */
@Component({
  selector: 'app-audit-list',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    StatusChipComponent,
  ],
  templateUrl: './audit-list.component.html',
  styleUrl: './audit-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditListComponent implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly entries = signal<readonly AuditEntryView[]>([]);
  readonly accounts = signal<AccountView[]>([]);

  readonly accountId = signal(ALL_ACCOUNTS);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly totalElements = signal(0);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly pageSizeOptions: readonly number[] = [10, 25, 50, 100];
  readonly allAccounts = ALL_ACCOUNTS;
  readonly resultTone = auditResultTone;
  readonly humanize = humanizeAction;

  readonly displayedColumns: readonly string[] = [
    'occurredAt',
    'account',
    'action',
    'result',
    'source',
    'correlationId',
  ];

  private readonly emailById = computed(
    () => new Map(this.accounts().map((account) => [account.accountId, account.email] as const)),
  );

  ngOnInit(): void {
    // The account list only labels the rows and fills the filter: the page works without it.
    this.accountsService
      .list()
      .pipe(catchError(() => of<AccountView[]>([])))
      .subscribe((accounts) => this.accounts.set(accounts));

    // The URL is the source of truth of the filter; every change reloads from page 0.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.accountId.set(params.get('accountId') ?? ALL_ACCOUNTS);
      this.pageIndex.set(0);
      this.load();
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.accountsService
      .listAudit({
        page: this.pageIndex(),
        size: this.pageSize(),
        ...(this.accountId() ? { accountId: this.accountId() } : {}),
      })
      .subscribe({
        next: (page) => {
          this.entries.set(page.content);
          this.totalElements.set(page.totalElements);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The audit log could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }

  onAccountChange(accountId: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { accountId: accountId || null },
      queryParamsHandling: 'merge',
    });
  }

  onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.load();
  }

  accountLabel(entry: AuditEntryView): string {
    if (!entry.accountId) {
      return 'No account';
    }
    return this.emailById().get(entry.accountId) ?? entry.accountId;
  }
}

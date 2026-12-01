import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, exhaustMap, of, switchMap, timer } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { AccountRow, AuditEntryView } from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { TABLE_PAGE_SIZE, TableFooterComponent } from '../../shared/table-pagination/table-footer.component';
import { auditResultTone, humanizeAction, roleLabel } from '../accounts/account-format';

/** Sentinel of the "all accounts" option (an empty `accountId` means no filter). */
const ALL_ACCOUNTS = '';
const REFRESH_INTERVAL_MS = 30_000;

/**
 * Audit trail (`GET /audit-entries`): paginated by the server and filterable by
 * account and action. Both filters live in the URL (`/audit?accountId=…`), so the account
 * detail page can deep-link here and a filtered view can be shared or reloaded.
 *
 * Entries without an account are attempts without an authenticated identity.
 */
@Component({
  selector: 'app-audit-list',
  standalone: true,
  imports: [
    TranslatePipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    TableFooterComponent,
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
  private readonly reloadRequests = new Subject<void>();

  readonly entries = signal<readonly AuditEntryView[]>([]);
  private readonly accounts = signal<AccountRow[]>([]);
  readonly auditAccounts = computed(() => this.accounts().flatMap(({ account, assignment }) => {
    const role = assignment?.roleType;
    if (role === 'PARKING_ADMIN' || role === 'SUPER_ADMIN') {
      return [{ id: account.accountId, label: `${account.email} · ${roleLabel(role)}` }];
    }
    return [];
  }));
  readonly actions = signal<string[]>([]);

  readonly accountId = signal(ALL_ACCOUNTS);
  readonly action = signal('');
  readonly pageIndex = signal(0);
  readonly totalPages = signal(0);

  readonly totalElements = signal(0);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly allAccounts = ALL_ACCOUNTS;
  readonly resultTone = auditResultTone;
  readonly actionLabel = humanizeAction;
  readonly trackEntry = (_: number, entry: AuditEntryView) => entry.auditId;

  readonly displayedColumns: readonly string[] = [
    'occurredAt',
    'account',
    'action',
    'result',
    'correlationId',
  ];

  private readonly emailById = computed(
    () => new Map(this.accounts().map(({ account }) => [account.accountId, account.email] as const)),
  );

  ngOnInit(): void {
    // The account list only labels the rows and fills the filter: the page works without it.
    this.accountsService
      .listWithRoles()
      .pipe(catchError(() => of<AccountRow[]>([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((accounts) => this.accounts.set(accounts));

    timer(0, REFRESH_INTERVAL_MS).pipe(
      exhaustMap(() => this.accountsService.listAuditActions().pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((actions) => this.actions.set(actions));

    this.reloadRequests.pipe(
      switchMap(() => {
        const accountId = this.accountId();
        const action = this.action();
        const page = this.pageIndex();
        return timer(0, REFRESH_INTERVAL_MS).pipe(
          exhaustMap((tick) => this.accountsService.listAudit({
            page,
            size: TABLE_PAGE_SIZE,
            ...(action ? { action } : {}),
            ...(accountId ? { accountId } : {}),
          }).pipe(
            catchError(() => {
              if (tick === 0) {
                this.error.set('The audit log could not be loaded. Please try again.');
                this.loading.set(false);
              }
              return EMPTY;
            }),
          )),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      this.totalPages.set(page.totalPages);
      this.totalElements.set(page.totalElements);
      if (this.pageIndex() >= Math.max(1, page.totalPages)) {
        this.pageIndex.set(Math.max(0, page.totalPages - 1));
        this.load(true);
        return;
      }
      this.entries.set(page.content);
      this.error.set(null);
      this.loading.set(false);
    });

    // The URL is the source of truth of the filter; every change reloads from page 0.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.accountId.set(params.get('accountId') ?? ALL_ACCOUNTS);
      this.action.set(params.get('action') ?? '');
      this.pageIndex.set(0);
      this.load();
    });
  }

  load(keepEntries = false): void {
    this.loading.set(!keepEntries);
    this.error.set(null);
    this.reloadRequests.next();
  }

  onFilterChange(filter: 'accountId' | 'action', value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [filter]: value || null },
      queryParamsHandling: 'merge',
    });
  }

  onPage(index: number): void {
    if (index < 0 || index >= this.totalPages() || index === this.pageIndex()) return;
    this.pageIndex.set(index);
    this.load(true);
  }

  accountLabel(entry: AuditEntryView): string {
    if (!entry.accountId) {
      return 'No account';
    }
    return this.emailById().get(entry.accountId) ?? entry.accountId;
  }
}

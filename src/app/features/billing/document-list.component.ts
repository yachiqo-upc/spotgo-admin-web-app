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
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { PagedTableComponent } from '../../shared/table-pagination/paged-table.component';

import {
  BILLING_DOCUMENT_STATUSES,
  BILLING_DOCUMENT_TYPES,
  BillingDocumentStatus,
  BillingDocumentType,
  BillingDocumentView,
  SubscriptionView,
} from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import {
  BillingDocumentDialogComponent,
  BillingDocumentDialogData,
} from './billing-document-dialog.component';
import { documentStatusTone, documentTypeLabel, enumLabel } from './billing-format';

type TypeFilter = 'ALL' | BillingDocumentType;
type StatusFilter = 'ALL' | BillingDocumentStatus;

/**
 * Electronic invoices and receipts (US22). A document only carries its
 * `paymentId`, so the Tenant is resolved through the subscription that was paid
 * with it; when that lookup fails the Tenant column degrades to "—".
 */
@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [
    TranslatePipe,
    DatePipe,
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
  templateUrl: './document-list.component.html',
  styleUrls: ['./billing-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentListComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly tenantsService = inject(TenantsService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly documents = signal<BillingDocumentView[]>([]);
  private readonly subscriptions = signal<SubscriptionView[]>([]);
  private readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly query = signal('');
  readonly typeFilter = signal<TypeFilter>('ALL');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly types = BILLING_DOCUMENT_TYPES;
  readonly statuses = BILLING_DOCUMENT_STATUSES;
  readonly typeLabel = documentTypeLabel;
  readonly statusLabel = enumLabel;
  readonly statusTone = documentStatusTone;

  readonly displayedColumns: readonly string[] = [
    'number',
    'type',
    'legalName',
    'tenant',
    'issuedAt',
    'status',
    'actions',
  ];

  /** `paymentId` → Tenant name, through the subscription paid with it. */
  private readonly tenantByPayment = computed(() => {
    const names = new Map(this.tenants().map((tenant) => [tenant.tenantId, tenant.name] as const));
    return new Map(
      this.subscriptions().map(
        (subscription) =>
          [subscription.paymentId, names.get(subscription.tenantId) ?? null] as const,
      ),
    );
  });

  /** Newest documents first, narrowed by the search box and the filters. */
  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const type = this.typeFilter();
    const status = this.statusFilter();
    const tenantByPayment = this.tenantByPayment();

    return this.documents()
      .filter((document) => {
        if (type !== 'ALL' && document.documentType !== type) {
          return false;
        }
        if (status !== 'ALL' && document.status !== status) {
          return false;
        }
        if (!query) {
          return true;
        }
        return (
          `${document.series}-${document.documentNumber}`.toLowerCase().includes(query) ||
          document.legalName.toLowerCase().includes(query) ||
          document.documentId.toLowerCase().includes(query) ||
          (tenantByPayment.get(document.paymentId) ?? '').toLowerCase().includes(query)
        );
      })
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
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

  onTypeFilterChange(value: string): void {
    this.typeFilter.set(value as TypeFilter);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as StatusFilter);
  }

  tenantName(document: BillingDocumentView): string | null {
    return this.tenantByPayment().get(document.paymentId) ?? null;
  }

  openDetails(document: BillingDocumentView): void {
    const data: BillingDocumentDialogData = { document, tenantName: this.tenantName(document) };
    this.dialog.open(BillingDocumentDialogComponent, { data, width: '640px', maxWidth: '95vw' });
  }

  private load(): void {
    forkJoin({
      documents: this.billing.listBillingDocuments(),
      // Both lookups only enrich the Tenant column: the table works without them.
      subscriptions: this.billing
        .listSubscriptions()
        .pipe(catchError(() => of<SubscriptionView[]>([]))),
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ documents, subscriptions, tenants }) => {
          this.documents.set(documents);
          this.subscriptions.set(subscriptions);
          this.tenants.set(tenants);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The billing documents could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}

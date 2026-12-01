import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

import { BillingDocumentView } from '../../core/billing/billing.models';
import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { currencyLabel, documentStatusTone, documentTypeLabel, enumLabel, humanizeKey } from './billing-format';

/** Input of the document dialog. */
export interface BillingDocumentDialogData {
  readonly document: BillingDocumentView;
  /** Tenant the document was issued for, when it could be resolved. */
  readonly tenantName: string | null;
}

/** One line of the `taxData` list. */
interface TaxEntry {
  readonly label: string;
  readonly value: string;
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Read-only view of an electronic document: identification, issuer data and
 * the free-form `taxData` of the backend, rendered entry by entry because the
 * documentation does not fix its keys.
 */
@Component({
  selector: 'app-billing-document-dialog',
  standalone: true,
  imports: [TranslatePipe, DatePipe, MatButtonModule, MatDialogModule, StatusChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ typeLabel | t }} {{ data.document.series }}-{{ data.document.documentNumber }}</h2>
    <mat-dialog-content>
      <dl class="doc">
        <div>
          <dt>{{ 'Status' | t }}</dt>
          <dd>
            <app-status-chip
              [label]="statusLabel"
              [tone]="statusTone"
            />
          </dd>
        </div>
        <div>
          <dt>{{ 'Issued' | t }}</dt>
          <dd>{{ data.document.issuedAt | date: 'medium' : undefined : ('en-US' | t) }}</dd>
        </div>
        <div>
          <dt>{{ 'Legal name' | t }}</dt>
          <dd>{{ data.document.legalName }}</dd>
        </div>
        <div>
          <dt>{{ 'Tenant' | t }}</dt>
          <dd>{{ data.tenantName ?? '—' }}</dd>
        </div>
        <div>
          <dt>{{ 'Document ID' | t }}</dt>
          <dd class="doc__mono">{{ data.document.documentId }}</dd>
        </div>
        <div>
          <dt>{{ 'Payment ID' | t }}</dt>
          <dd class="doc__mono">{{ data.document.paymentId }}</dd>
        </div>
      </dl>

      <p class="doc__empty">{{ 'These documents are simulated for the academic project and have no tax validity before SUNAT.' | t }}</p>
      <h3 class="doc__heading">{{ 'Tax data' | t }}</h3>
      @if (taxEntries.length === 0) {
        <p class="doc__empty">{{ 'This document carries no tax data.' | t }}</p>
      } @else {
        <dl class="doc">
          @for (entry of taxEntries; track entry.label) {
            <div>
              <dt>{{ entry.label | t }}</dt>
              <dd>{{ entry.value }}</dd>
            </div>
          }
        </dl>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'Close' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .doc {
      margin: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;

      dt {
        margin: 0 0 4px;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--mat-sys-on-surface-variant);
      }

      dd {
        margin: 0;
        font-size: 0.938rem;
        color: var(--mat-sys-on-surface);
        overflow-wrap: anywhere;
      }
    }

    .doc__mono {
      font-size: 0.8125rem;
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
    }

    .doc__heading {
      margin: 24px 0 12px;
      font-size: 1rem;
      font-weight: 600;
    }

    .doc__empty {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class BillingDocumentDialogComponent {
  protected readonly data = inject<BillingDocumentDialogData>(MAT_DIALOG_DATA);

  protected readonly typeLabel = documentTypeLabel(this.data.document.documentType);
  protected readonly statusLabel = enumLabel(this.data.document.status);
  protected readonly statusTone = documentStatusTone(this.data.document.status);

  protected readonly taxEntries: readonly TaxEntry[] = Object.entries(this.data.document.taxData)
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]) => ({
      label: humanizeKey(key),
      value: key === 'currency' ? currencyLabel(String(value)) :
        typeof value === 'number' ? NUMBER_FORMAT.format(value) : String(value),
    }));
}

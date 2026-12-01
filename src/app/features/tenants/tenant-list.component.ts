import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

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

import { StatusChipComponent } from '../../shared/status-chip/status-chip.component';
import { TenantStatus, TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';

type StatusFilter = 'ALL' | TenantStatus;

import { TenantOnboardComponent } from './tenant-onboard.component';

/**
 * Tenants list (US14 console side): every B2B client with its Parking
 * Facility, searchable by name/address and filterable by status.
 */
@Component({
  selector: 'app-tenant-list',
  standalone: true,
  imports: [
    TranslatePipe,
    StatusChipComponent,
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
  ],
  templateUrl: './tenant-list.component.html',
  styleUrl: './tenant-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantListComponent implements OnInit {
  private readonly dialog = inject(MatDialog);
  private readonly tenantsService = inject(TenantsService);

  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly query = signal('');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly displayedColumns: readonly string[] = [
    'name',
    'address',
    'status',
    'coordinates',
    'contact',
    'actions',
  ];

  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const status = this.statusFilter();

    return this.tenants().filter((tenant) => {
      if (status !== 'ALL' && tenant.status !== status) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        tenant.name.toLowerCase().includes(query) ||
        tenant.address.toLowerCase().includes(query) ||
        tenant.tenantId.toLowerCase().includes(query)
      );
    });
  });

  openClientRegistration(): void {
    this.dialog.open(TenantOnboardComponent, {
      width: '800px',
      maxWidth: 'calc(100vw - 32px)',
    });
  }

  ngOnInit(): void {
    this.tenantsService.list().subscribe({
      next: (tenants) => {
        this.tenants.set(tenants);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('The tenant list could not be loaded. Please try again.');
        this.loading.set(false);
      },
    });
  }

  onQueryChange(value: string): void {
    this.query.set(value);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as StatusFilter);
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.ngOnInit();
  }

  formatCoordinates(tenant: TenantView): string {
    const { latitude, longitude } = tenant.coordinates;
    return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
  }

  contactOf(tenant: TenantView): string {
    return tenant.contactData.email ?? tenant.contactData.phone ?? '—';
  }
}

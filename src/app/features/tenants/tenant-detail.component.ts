import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { TenantStatus, TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/confirm-dialog/confirm-dialog.component';

/**
 * Detail of a Tenant: company, facility, contact and rules, with the actions
 * to edit it and to suspend/activate it (the latter behind a confirmation).
 */
@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './tenant-detail.component.html',
  styleUrl: './tenant-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly tenantsService = inject(TenantsService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly tenant = signal<TenantView | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** True while a status change is in flight (disables the action). */
  readonly changingStatus = signal(false);

  /** Set when arriving from the wizard (`?onboarded=1&invitation=…`). */
  readonly invitation = signal<string | null>(null);

  readonly rulesJson = computed(() => {
    const tenant = this.tenant();
    return tenant ? JSON.stringify(tenant.rules, null, 2) : '';
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('onboarded') === '1') {
      this.invitation.set(params.get('invitation'));
    }

    const tenantId = this.route.snapshot.paramMap.get('tenantId') ?? '';
    this.tenantsService.get(tenantId).subscribe({
      next: (tenant) => {
        this.tenant.set(tenant);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('The tenant could not be loaded. It may not exist.');
        this.loading.set(false);
      },
    });
  }

  retry(): void {
    this.loading.set(true);
    this.error.set(null);
    this.ngOnInit();
  }

  /** Asks for confirmation and then suspends or activates the Tenant. */
  toggleStatus(): void {
    const current = this.tenant();
    if (!current || this.changingStatus()) {
      return;
    }

    const next: TenantStatus = current.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const suspending = next === 'SUSPENDED';

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: suspending ? 'Suspend this tenant?' : 'Activate this tenant?',
          message: suspending
            ? `${current.name} will be marked as SUSPENDED. You can activate it again at any time.`
            : `${current.name} will be marked as ACTIVE again.`,
          confirmLabel: suspending ? 'Suspend' : 'Activate',
        },
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.applyStatus(current, next);
        }
      });
  }

  private applyStatus(current: TenantView, status: TenantStatus): void {
    this.changingStatus.set(true);
    this.tenantsService.changeStatus(current, status).subscribe({
      next: (updated) => {
        this.tenant.set(updated);
        this.changingStatus.set(false);
        this.snackBar.open(
          `${updated.name} is now ${updated.status}.`,
          'Dismiss',
          { duration: 4000 },
        );
      },
      error: () => {
        this.changingStatus.set(false);
        this.snackBar.open('The status could not be changed. Please try again.', 'Dismiss', {
          duration: 6000,
        });
      },
    });
  }
}

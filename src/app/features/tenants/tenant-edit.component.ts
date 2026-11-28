import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { TenantView, UpdateTenantRequest } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';

/**
 * Edit form of a Tenant: company, contact, facility data and operating rules.
 *
 * Saves with `PUT /tenants/{tenantId}`. The status is not editable here (it has
 * its own action in the detail page) but it is resent unchanged, and any
 * `allocation_rules` stored in the `rules` JSONB are preserved because this
 * form does not expose them.
 */
@Component({
  selector: 'app-tenant-edit',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './tenant-edit.component.html',
  styleUrl: './tenant-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantEditComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tenantsService = inject(TenantsService);
  private readonly snackBar = inject(MatSnackBar);

  readonly tenant = signal<TenantView | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', [Validators.required]],
    website: [''],
    address: ['', [Validators.required, Validators.maxLength(240)]],
    latitude: [0, [Validators.required, Validators.min(-90), Validators.max(90)]],
    longitude: [0, [Validators.required, Validators.min(-180), Validators.max(180)]],
    periodMinutes: [60, [Validators.required, Validators.min(1)]],
    pricePerPeriod: [0, [Validators.required, Validators.min(0)]],
    overstayTolerance: [0, [Validators.required, Validators.min(0)]],
    lockDuration: [0, [Validators.required, Validators.min(0)]],
    coexistenceRules: [''],
  });

  ngOnInit(): void {
    const tenantId = this.route.snapshot.paramMap.get('tenantId') ?? '';
    this.tenantsService.get(tenantId).subscribe({
      next: (tenant) => {
        this.tenant.set(tenant);
        this.form.patchValue({
          name: tenant.name,
          contactEmail: tenant.contactData.email ?? '',
          contactPhone: tenant.contactData.phone ?? '',
          website: tenant.contactData.website ?? '',
          address: tenant.address,
          latitude: tenant.coordinates.latitude,
          longitude: tenant.coordinates.longitude,
          periodMinutes: tenant.rules.tariff_rules.period_minutes,
          pricePerPeriod: tenant.rules.tariff_rules.price_per_period,
          overstayTolerance: tenant.rules.overstay_tolerance_minutes,
          lockDuration: tenant.rules.lock_duration_minutes,
          coexistenceRules: tenant.rules.coexistence_rules.join('\n'),
        });
        this.form.markAsPristine();
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('The tenant could not be loaded. It may not exist.');
        this.loading.set(false);
      },
    });
  }

  save(): void {
    const current = this.tenant();
    if (!current) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.saveError.set('Complete every mandatory field before saving.');
      return;
    }

    this.saveError.set(null);
    this.saving.set(true);

    this.tenantsService.update(current.tenantId, this.buildRequest(current)).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.snackBar.open(`${updated.name} was updated.`, 'Dismiss', { duration: 4000 });
        void this.router.navigate(['/tenants', updated.tenantId]);
      },
      error: (err: { status?: number }) => {
        this.saving.set(false);
        this.saveError.set(this.messageFor(err.status));
      },
    });
  }

  /** Builds the `PUT /tenants/{tenantId}` body from the form. */
  private buildRequest(current: TenantView): UpdateTenantRequest {
    const value = this.form.getRawValue();
    const coexistenceRules = value.coexistenceRules
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    return {
      name: value.name.trim(),
      address: value.address.trim(),
      coordinates: {
        latitude: Number(value.latitude),
        longitude: Number(value.longitude),
      },
      contactData: {
        email: value.contactEmail.trim(),
        phone: value.contactPhone.trim(),
        ...(value.website.trim() ? { website: value.website.trim() } : {}),
      },
      rules: {
        ...current.rules,
        tariff_rules: {
          period_minutes: Number(value.periodMinutes),
          price_per_period: Number(value.pricePerPeriod),
        },
        overstay_tolerance_minutes: Number(value.overstayTolerance),
        lock_duration_minutes: Number(value.lockDuration),
        coexistence_rules: coexistenceRules,
      },
      status: current.status,
    };
  }

  private messageFor(status?: number): string {
    switch (status) {
      case 400:
        return 'The submitted data is incomplete or invalid. Review the highlighted fields.';
      case 404:
        return 'This tenant no longer exists.';
      case 409:
        return 'Another tenant already uses this name.';
      case 401:
      case 403:
        return 'Your session does not allow this operation. Sign in again.';
      default:
        return 'The changes could not be saved. Please try again.';
    }
  }

  /** Message of a field error; empty when the control has no error. */
  fieldError(control: string, label: string): string {
    const errors = (this.form.get(control) as AbstractControl | null)?.errors;
    if (!errors) {
      return '';
    }
    if (errors['required']) {
      return `${label} is required.`;
    }
    if (errors['email']) {
      return 'Enter a valid email address.';
    }
    if (errors['min']) {
      return `${label} must be at least ${errors['min'].min}.`;
    }
    if (errors['max']) {
      return `${label} must be at most ${errors['max'].max}.`;
    }
    if (errors['maxlength']) {
      return `${label} must be at most ${errors['maxlength'].requiredLength} characters.`;
    }
    return '';
  }
}

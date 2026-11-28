import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import {
  ProvisionParkingAdminRequest,
  ProvisionParkingAdminResult,
} from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import { accountErrorMessage } from './account-format';

type ProvisionField = 'firstName' | 'lastName' | 'email' | 'phone' | 'tenantId';

/**
 * US15: provisions a Parking Admin account bound to a single active Tenant.
 *
 * The backend creates the account (PENDING), its only role assignment and its
 * profile, then emails a setup code. Scenario 2 (incomplete data, inactive
 * Tenant, duplicated identity) is covered by the field validators, by listing
 * only active Tenants and by the backend error causes shown on submit.
 */
@Component({
  selector: 'app-account-provision',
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
    MatSelectModule,
  ],
  templateUrl: './account-provision.component.html',
  styleUrl: './account-provision.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountProvisionComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly accountsService = inject(AccountsService);
  private readonly tenantsService = inject(TenantsService);

  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly result = signal<ProvisionParkingAdminResult | null>(null);

  /** Only active Tenants can receive a Parking Admin (US15 scenario 2). */
  readonly activeTenants = computed(() => this.tenants().filter((tenant) => tenant.status === 'ACTIVE'));

  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    tenantId: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.tenantsService.list().subscribe({
      next: (tenants) => {
        this.tenants.set(tenants);
        this.loading.set(false);

        // `?tenantId=` preselects the Tenant (only when it is active).
        const preset = this.route.snapshot.queryParamMap.get('tenantId');
        if (preset && this.activeTenants().some((tenant) => tenant.tenantId === preset)) {
          this.form.controls.tenantId.setValue(preset);
        }
      },
      error: () => {
        this.loadError.set('The Tenants could not be loaded. Please try again.');
        this.loading.set(false);
      },
    });
  }

  reload(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ngOnInit();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Complete every mandatory field before submitting.');
      return;
    }

    this.submitError.set(null);
    this.submitting.set(true);

    this.accountsService.provisionParkingAdmin(this.buildRequest()).subscribe({
      next: (result) => {
        this.submitting.set(false);
        this.result.set(result);
      },
      error: (err: { status?: number; error?: { code?: string } }) => {
        this.submitting.set(false);
        this.submitError.set(accountErrorMessage(err));
      },
    });
  }

  /** Starts over with an empty form after a successful provisioning. */
  provisionAnother(): void {
    this.form.reset({ firstName: '', lastName: '', email: '', phone: '', tenantId: '' });
    this.result.set(null);
    this.submitError.set(null);
  }

  tenantName(tenantId: string): string {
    return this.tenants().find((tenant) => tenant.tenantId === tenantId)?.name ?? tenantId;
  }

  private buildRequest(): ProvisionParkingAdminRequest {
    const value = this.form.getRawValue();
    return {
      email: value.email.trim(),
      firstName: value.firstName.trim(),
      lastName: value.lastName.trim(),
      phone: value.phone.trim(),
      tenantId: value.tenantId,
    };
  }

  /** Message of a field error; empty when the control has no error. */
  fieldError(control: ProvisionField, label: string): string {
    const errors = this.form.controls[control].errors;
    if (!errors) {
      return '';
    }
    if (errors['required']) {
      return `${label} is required.`;
    }
    if (errors['email']) {
      return 'Enter a valid email address.';
    }
    if (errors['maxlength']) {
      return `${label} must be at most ${errors['maxlength'].requiredLength} characters.`;
    }
    return '';
  }
}

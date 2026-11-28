import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatStepperModule } from '@angular/material/stepper';

import {
  OnboardTenantRequest,
  OnboardTenantResult,
} from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';

/**
 * US14 onboarding wizard: register a B2B client and enable its initial
 * Parking Admin in a single confirmed operation.
 *
 * Steps mirror the acceptance criteria:
 *   1. Company data        → Tenant record
 *   2. Parking facility    → address, coordinates and operating rules
 *   3. Parking Admin       → account + profile + invitation (created server side)
 *   4. Review and confirm  → single `POST /tenants/onboard`
 *
 * Scenario 2 (missing mandatory data) is handled by the step validators: the
 * confirm action stays disabled until every required field is filled.
 */
@Component({
  selector: 'app-tenant-onboard',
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
    MatStepperModule,
  ],
  templateUrl: './tenant-onboard.component.html',
  styleUrl: './tenant-onboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantOnboardComponent {
  private readonly fb = inject(FormBuilder);
  private readonly tenantsService = inject(TenantsService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  /** Step 1 — the company (Tenant). */
  readonly companyForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', [Validators.required]],
    website: [''],
  });

  /** Step 2 — the single Parking Facility and its operating rules. */
  readonly facilityForm = this.fb.nonNullable.group({
    address: ['', [Validators.required, Validators.maxLength(240)]],
    latitude: [-12.0464, [Validators.required, Validators.min(-90), Validators.max(90)]],
    longitude: [-77.0428, [Validators.required, Validators.min(-180), Validators.max(180)]],
    periodMinutes: [60, [Validators.required, Validators.min(1)]],
    pricePerPeriod: [4.0, [Validators.required, Validators.min(0)]],
    overstayTolerance: [15, [Validators.required, Validators.min(0)]],
    lockDuration: [10, [Validators.required, Validators.min(0)]],
    coexistenceRules: [''],
  });

  /** Step 3 — the initial Parking Admin account. */
  readonly adminForm = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
  });

  /** Step 4 — the invitation confirmation required to submit. */
  readonly reviewForm = this.fb.nonNullable.group({
    acceptInvitation: [false, [Validators.requiredTrue]],
  });

  get canConfirm(): boolean {
    return (
      this.companyForm.valid &&
      this.facilityForm.valid &&
      this.adminForm.valid &&
      this.reviewForm.valid
    );
  }

  confirm(): void {
    if (!this.canConfirm) {
      this.error.set('Complete every mandatory field before confirming.');
      return;
    }

    this.error.set(null);
    this.submitting.set(true);

    this.tenantsService.onboard(this.buildRequest()).subscribe({
      next: (result) => this.onCreated(result),
      error: (err: { status?: number }) => {
        this.submitting.set(false);
        this.error.set(this.messageFor(err.status));
      },
    });
  }

  /** Builds the exact `POST /tenants/onboard` payload from the three steps. */
  private buildRequest(): OnboardTenantRequest {
    const company = this.companyForm.getRawValue();
    const facility = this.facilityForm.getRawValue();
    const admin = this.adminForm.getRawValue();

    const coexistenceRules = facility.coexistenceRules
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    return {
      name: company.name.trim(),
      address: facility.address.trim(),
      coordinates: {
        latitude: Number(facility.latitude),
        longitude: Number(facility.longitude),
      },
      contactData: {
        email: company.contactEmail.trim(),
        phone: company.contactPhone.trim(),
        ...(company.website.trim() ? { website: company.website.trim() } : {}),
      },
      rules: {
        tariff_rules: {
          period_minutes: Number(facility.periodMinutes),
          price_per_period: Number(facility.pricePerPeriod),
        },
        overstay_tolerance_minutes: Number(facility.overstayTolerance),
        lock_duration_minutes: Number(facility.lockDuration),
        coexistence_rules: coexistenceRules,
      },
      parkingAdmin: {
        email: admin.email.trim(),
        firstName: admin.firstName.trim(),
        lastName: admin.lastName.trim(),
        phone: admin.phone.trim(),
      },
    };
  }

  private onCreated(result: OnboardTenantResult): void {
    this.submitting.set(false);
    void this.router.navigate(['/tenants', result.tenant.tenantId], {
      queryParams: { onboarded: '1', invitation: result.invitationEmail },
    });
  }

  private messageFor(status?: number): string {
    switch (status) {
      case 400:
        return 'The submitted data is incomplete or invalid. Review the highlighted fields.';
      case 409:
        return 'A tenant with this name or an account with this email already exists.';
      case 401:
      case 403:
        return 'Your session does not allow this operation. Sign in again.';
      default:
        return 'The client could not be registered. Please try again.';
    }
  }

  /** Message of a field error; empty when the control has no visible error. */
  fieldError(form: AbstractControl, control: string, label: string): string {
    const errors = form.get(control)?.errors;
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
    if (errors['requiredTrue']) {
      return 'Confirm the invitation to continue.';
    }
    return '';
  }

  /** Marks every control of a step as touched so its errors become visible. */
  markTouched(form: AbstractControl): void {
    form.markAllAsTouched();
  }
}

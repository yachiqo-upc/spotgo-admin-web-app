import { LanguageService } from '../../core/i18n/language.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { confirmDiscardOnClose } from '../../shared/confirm-dialog/confirm-discard-on-close';

import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { NumberStepControlsComponent } from '../../shared/number-step-controls.component';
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
    TranslatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    NumberStepControlsComponent,
    MatProgressBarModule,
    MatStepperModule,
  ],
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { subscriptSizing: 'dynamic' } }],
  templateUrl: './tenant-onboard.component.html',
  styleUrl: './tenant-onboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantOnboardComponent {
  private readonly i18n = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly tenantsService = inject(TenantsService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialogRef<TenantOnboardComponent>);

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  /** Step 1 — the company (Tenant). */
  readonly companyForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    ruc: ['', [Validators.required, Validators.pattern(/^[0-9]{11}$/)]],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', [Validators.required]],
    website: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  /** Step 2 — the single Parking Facility and its operating rules. */
  readonly facilityForm = this.fb.nonNullable.group({
    address: ['', [Validators.required, Validators.maxLength(240)]],
    latitude: this.fb.control<number | null>(null, [Validators.required, Validators.min(-90), Validators.max(90)]),
    longitude: this.fb.control<number | null>(null, [Validators.required, Validators.min(-180), Validators.max(180)]),
    periodMinutes: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    pricePerPeriod: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    overstayTolerance: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    lockDuration: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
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

  readonly cancel = confirmDiscardOnClose(
    this.dialog,
    () => [this.companyForm, this.facilityForm, this.adminForm, this.reviewForm].some((form) => form.dirty),
    () => this.submitting(),
  );

  confirm(): void {
    if (this.submitting()) return;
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
      ruc: company.ruc,
      address: facility.address.trim(),
      coordinates: {
        latitude: Number(facility.latitude),
        longitude: Number(facility.longitude),
      },
      contactData: {
        email: company.contactEmail.trim(),
        phone: company.contactPhone.trim(),
        website: company.website.trim(),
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
    this.dialog.close();
    void this.router.navigate(['/tenants', result.tenant.tenantId], {
      queryParams: { onboarded: '1', invitation: result.invitationEmail },
    });
  }

  private messageFor(status?: number): string {
    switch (status) {
      case 400:
        return 'The submitted data is incomplete or invalid. Review the highlighted fields.';
      case 503:
        return 'The invitation email could not be sent. No client or account was created.';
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
      return this.i18n.translate('{field} is required.', { field: this.i18n.translate(label) });
    }
    if (errors['pattern']) {
      return control === 'ruc' ? 'Enter an 11-digit RUC.' : this.i18n.translate('{field} is required.', { field: this.i18n.translate(label) });
    }
    if (errors['email']) {
      return 'Enter a valid email address.';
    }
    if (errors['min']) {
      return this.i18n.translate('{field} must be at least {limit}.', { field: this.i18n.translate(label), limit: errors['min'].min });
    }
    if (errors['max']) {
      return this.i18n.translate('{field} must be at most {limit}.', { field: this.i18n.translate(label), limit: errors['max'].max });
    }
    if (errors['maxlength']) {
      return this.i18n.translate('{field} must be at most {limit} characters.', { field: this.i18n.translate(label), limit: errors['maxlength'].requiredLength });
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

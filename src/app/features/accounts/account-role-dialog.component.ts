import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { confirmDiscardOnClose } from '../../shared/confirm-dialog/confirm-discard-on-close';

import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import { AssignRoleRequest, USER_ROLES, UserRole } from '../../core/accounts/account.models';
import { TenantView } from '../../core/tenants/tenant.models';
import { roleLabel } from './account-format';

/** Input of the role dialog. */
export interface AccountRoleDialogData {
  readonly email: string;
  readonly currentRole: UserRole | null;
  readonly currentTenantId: string | null;
  /** Active Tenants only: a Parking Admin can only belong to an active one. */
  readonly tenants: readonly TenantView[];
}

/**
 * Assigns the single role of an account. `PARKING_ADMIN` additionally requires
 * exactly one active Tenant; the platform roles must not carry one. Closes with
 * an `AssignRoleRequest`, or `undefined` when cancelled.
 */
@Component({
  selector: 'app-account-role-dialog',
  standalone: true,
  imports: [TranslatePipe, ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ 'Assign role' | t }}</h2>
    <mat-dialog-content>
      <form id="role-account-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <p class="dialog__text">
          {{ 'Each account has a single role. Changes apply to' | t }} <strong>{{ data.email }}</strong>.
        </p>

        <mat-form-field appearance="outline" class="dialog__field">
          <mat-label>{{ 'Role' | t }}</mat-label>
          <mat-select formControlName="roleType" (selectionChange)="onRoleChange($event.value)">
            @for (role of roles; track role) {
              <mat-option [value]="role">{{ (label(role)) | t }}</mat-option>
            }
          </mat-select>
          <mat-error>{{ 'Choose a role.' | t }}</mat-error>
        </mat-form-field>

        @if (needsTenant()) {
          <mat-form-field appearance="outline" class="dialog__field">
            <mat-label>{{ 'Tenant' | t }}</mat-label>
            <mat-select formControlName="tenantId">
              @for (tenant of data.tenants; track tenant.tenantId) {
                <mat-option [value]="tenant.tenantId">{{ tenant.name }}</mat-option>
              }
            </mat-select>
            <mat-hint>{{ 'A Parking Admin belongs to exactly one active Tenant.' | t }}</mat-hint>
            <mat-error>{{ 'Choose the Tenant of this Parking Admin.' | t }}</mat-error>
          </mat-form-field>

          @if (data.tenants.length === 0) {
            <p class="dialog__note" role="alert">
              {{ 'There are no active Tenants. Register or activate a client first.' | t }}
            </p>
          }
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="cancel()">{{ 'Cancel' | t }}</button>
      <button mat-flat-button color="primary" type="submit" form="role-account-form" [disabled]="form.invalid">
        {{ 'Assign' | t }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .dialog__text {
      margin: 0 0 24px;
      line-height: 1.5;
      color: var(--mat-sys-on-surface-variant);
      overflow-wrap: anywhere;
    }

    .dialog__field {
      width: 100%;
    }

    .dialog__note {
      margin: 8px 0 0;
      padding: 12px;
      border-radius: var(--spotgo-control-radius);
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
      font-size: 0.875rem;
      line-height: 1.4;
    }
  `,
})
export class AccountRoleDialogComponent {
  protected readonly data = inject<AccountRoleDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AccountRoleDialogComponent, AssignRoleRequest>);
  private readonly fb = inject(FormBuilder);

  protected readonly roles = USER_ROLES;
  protected readonly label = roleLabel;

  protected readonly form = this.fb.group({
    roleType: this.fb.control<UserRole | null>(this.data.currentRole, Validators.required),
    tenantId: this.fb.control<string | null>(this.data.currentTenantId),
  });

  private readonly selectedRole = signal<UserRole | null>(this.data.currentRole);
  protected readonly needsTenant = computed(() => this.selectedRole() === 'PARKING_ADMIN');

  constructor() {
    this.applyTenantRule(this.data.currentRole);
  }

  protected onRoleChange(role: UserRole): void {
    this.selectedRole.set(role);
    this.applyTenantRule(role);
  }

  protected submit(): void {
    const { roleType, tenantId } = this.form.getRawValue();
    if (this.form.invalid || roleType === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close({
      roleType,
      tenantId: roleType === 'PARKING_ADMIN' ? tenantId : null,
    });
  }

  protected readonly cancel = confirmDiscardOnClose(this.dialogRef, () => this.form.dirty);

  /** The Tenant is required for PARKING_ADMIN and cleared for the platform roles. */
  private applyTenantRule(role: UserRole | null): void {
    const control = this.form.controls.tenantId;
    if (role === 'PARKING_ADMIN') {
      control.setValidators(Validators.required);
      if (!this.data.tenants.some((tenant) => tenant.tenantId === control.value)) {
        control.setValue(null);
      }
    } else {
      control.clearValidators();
      control.setValue(null);
    }
    control.updateValueAndValidity();
  }
}

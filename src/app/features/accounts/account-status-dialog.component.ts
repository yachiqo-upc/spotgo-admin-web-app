import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { confirmDiscardOnClose } from '../../shared/confirm-dialog/confirm-discard-on-close';

import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import { ACCOUNT_STATUSES, AccountStatus } from '../../core/accounts/account.models';

/** Input of the status dialog. */
export interface AccountStatusDialogData {
  readonly email: string;
  readonly current: AccountStatus;
}

/**
 * Lets the SuperAdmin pick the new status of an account. Closes with the chosen
 * `AccountStatus`, or `undefined` when cancelled.
 *
 * `PENDING` is never offered (an account cannot go back to it) and neither is
 * the current status.
 */
@Component({
  selector: 'app-account-status-dialog',
  standalone: true,
  imports: [TranslatePipe, ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ 'Change account status' | t }}</h2>
    <mat-dialog-content>
      <form id="status-account-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <p class="dialog__text">
          <strong>{{ data.email }}</strong> {{ 'is currently' | t }} <strong>{{ (data.current) | t }}</strong>.
        </p>

        <mat-form-field appearance="outline" class="dialog__field">
          <mat-label>{{ 'New status' | t }}</mat-label>
          <mat-select formControlName="status" (selectionChange)="selected.set($event.value)">
            @for (status of options; track status) {
              <mat-option [value]="status">{{ status | t }}</mat-option>
            }
          </mat-select>
          <mat-error>{{ 'Choose the new status.' | t }}</mat-error>
        </mat-form-field>

        @if (revokesSessions()) {
          <p class="dialog__note" role="note">
            {{ 'Any status other than ACTIVE revokes the active sessions of this account.' | t }}
          </p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="cancel()">{{ 'Cancel' | t }}</button>
      <button mat-flat-button color="primary" type="submit" form="status-account-form" [disabled]="form.invalid">
        {{ 'Apply' | t }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .dialog__text {
      margin: 0 0 16px;
      line-height: 1.5;
      color: var(--mat-sys-on-surface-variant);
      overflow-wrap: anywhere;
    }

    .dialog__field {
      width: 100%;
    }

    .dialog__note {
      margin: 0;
      padding: 12px;
      border-radius: var(--spotgo-control-radius);
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      font-size: 0.875rem;
      line-height: 1.4;
    }
  `,
})
export class AccountStatusDialogComponent {
  protected readonly data = inject<AccountStatusDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AccountStatusDialogComponent, AccountStatus>);
  private readonly fb = inject(FormBuilder);

  /** Statuses a SuperAdmin can move the account to. */
  protected readonly options: readonly AccountStatus[] = ACCOUNT_STATUSES.filter(
    (status) => status !== 'PENDING' && status !== this.data.current,
  );

  protected readonly form = this.fb.group({
    status: this.fb.control<AccountStatus | null>(null, Validators.required),
  });

  protected readonly selected = signal<AccountStatus | null>(null);
  protected readonly revokesSessions = computed(() => {
    const status = this.selected();
    return status !== null && status !== 'ACTIVE';
  });

  protected submit(): void {
    const status = this.form.controls.status.value;
    if (this.form.invalid || status === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(status);
  }

  protected readonly cancel = confirmDiscardOnClose(this.dialogRef, () => this.form.dirty);
}

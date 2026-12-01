import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { confirmDiscardOnClose } from '../../shared/confirm-dialog/confirm-discard-on-close';

import { AccountView } from '../../core/accounts/account.models';
import { AccountsService } from '../../core/accounts/accounts.service';
import { accountErrorMessage } from './account-format';

@Component({
  selector: 'app-invite-super-admin',
  imports: [TranslatePipe, ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ 'Invite SuperAdmin' | t }}</h2>
    <form [formGroup]="form" (ngSubmit)="invite()" novalidate>
      <mat-dialog-content>
        @if (created(); as account) {
          <p class="invite__message" role="status">{{ 'A setup code was sent to' | t }} {{ account.email }}.</p>
        } @else {
          <p class="invite__message">{{ 'SuperAdmins can manage accounts and Tenants across SpotGo.' | t }}</p>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="invite__field">
            <mat-label>{{ 'Email' | t }}</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="email" maxlength="254" />
            <mat-error>{{ 'Enter a valid email address.' | t }}</mat-error>
          </mat-form-field>
          @if (error(); as message) {
            <p class="inline-notice inline-notice--error" role="alert">{{ (message) | t }}</p>
          }
        }
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        @if (created()) {
          <button mat-button type="button" mat-dialog-close>{{ 'Done' | t }}</button>
          <button mat-flat-button type="button" [mat-dialog-close]="true">{{ 'Open account' | t }}</button>
        } @else {
          <button mat-button type="button" (click)="cancel()" [disabled]="sending()">{{ 'Cancel' | t }}</button>
          <button mat-flat-button type="submit" [disabled]="sending()">
            {{ (sending() ? 'Sending…' : 'Send invitation') | t }}
          </button>
        }
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .invite__message {
      margin: 0 0 16px;
      overflow-wrap: anywhere;
    }

    .invite__field {
      display: block;
      width: 100%;
    }

    .invite__field + .inline-notice {
      margin-top: 12px;
    }
  `,
})
export class InviteSuperAdminComponent {
  private readonly accounts = inject(AccountsService);
  private readonly dialog = inject(MatDialogRef<InviteSuperAdminComponent, boolean>);
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });
  readonly created = signal<AccountView | null>(null);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);

  readonly cancel = confirmDiscardOnClose(
    this.dialog,
    () => !this.created() && this.form.dirty,
    () => this.sending(),
  );

  invite(): void {
    if (this.sending() || this.created()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.error.set(null);
    this.sending.set(true);
    this.accounts.inviteSuperAdmin(this.form.controls.email.value.trim()).subscribe({
      next: (account) => {
        this.created.set(account);
        this.sending.set(false);
      },
      error: (error) => {
        this.error.set(accountErrorMessage(error));
        this.sending.set(false);
      },
    });
  }
}

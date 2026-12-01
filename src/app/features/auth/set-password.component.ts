import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-set-password',
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule],
  styleUrl: './sign-in.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="signin">
      <div class="signin__inner">
        <mat-card class="signin__card">
          <mat-card-content>
            <h1 class="signin__title">{{ 'Set your password' | t }}</h1>
            @if (saved()) {
              <p class="inline-notice inline-notice--success" role="status">{{ 'Password saved. You can sign in now.' | t }}</p>
            } @else {
              <form class="signin__form signin__form--setup" [formGroup]="form" (ngSubmit)="save()">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'Email' | t }}</mat-label>
                  <input matInput type="email" autocomplete="email" formControlName="email" />
                  <mat-error>{{ 'Enter a valid email address.' | t }}</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'Setup or reset code' | t }}</mat-label>
                  <input matInput inputmode="numeric" autocomplete="one-time-code" formControlName="code" />
                  <mat-error>{{ 'Enter the six-digit code.' | t }}</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'New password' | t }}</mat-label>
                  <input matInput [type]="showPassword() ? 'text' : 'password'" autocomplete="new-password" formControlName="newPassword" />
                  <button
                    mat-icon-button
                    matIconSuffix
                    class="signin__password-toggle"
                    type="button"
                    [attr.aria-label]="(showPassword() ? 'Hide password' : 'Show password') | t"
                    (click)="togglePasswordVisibility()"
                  >
                    <mat-icon aria-hidden="true">{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                  </button>
                  <mat-error>{{ 'Enter at least 8 characters.' | t }}</mat-error>
                </mat-form-field>
                <p>{{ 'Use uppercase and lowercase letters, a number, and a symbol.' | t }}</p>
                @if (error(); as message) { <p class="inline-notice inline-notice--error" role="alert">{{ (message) | t }}</p> }
                @if (notice(); as message) { <p class="inline-notice" role="status">{{ (message) | t }}</p> }
                <button mat-flat-button type="submit" [disabled]="busy()">{{ 'Save password' | t }}</button>
                <button mat-button type="button" [disabled]="busy()" (click)="requestCode()">{{ 'Request a new code' | t }}</button>
              </form>
            }
            <a mat-button class="signin__back" routerLink="/sign-in">
              <mat-icon aria-hidden="true">arrow_back</mat-icon>
              {{ 'Back to sign in' | t }}
            </a>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
})
export class SetPasswordComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/authentication/password-reset`;
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    code: ['', [Validators.required, Validators.pattern(/^[0-9]{6}$/)]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly busy = signal(false);
  readonly showPassword = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly saved = signal(false);

  togglePasswordVisibility(): void {
    this.showPassword.update((visible) => !visible);
  }

  requestCode(): void {
    if (this.busy()) return;
    const email = this.form.controls.email;
    if (email.invalid) {
      email.markAsTouched();
      return;
    }
    this.submit('request', { email: email.value.trim() }, () => {
      this.notice.set('If an eligible account exists, a new code will be sent.');
    });
  }

  save(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, code, newPassword } = this.form.getRawValue();
    this.submit('confirm', { email: email.trim(), code, newPassword }, () => {
      this.form.reset();
      this.saved.set(true);
    });
  }

  private submit(action: 'request' | 'confirm', body: object, onSuccess: () => void): void {
    this.error.set(null);
    this.notice.set(null);
    this.busy.set(true);
    this.http.post<void>(`${this.base}/${action}`, body).subscribe({
      next: () => {
        onSuccess();
        this.busy.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(error.error?.message || 'The request could not be completed. Please try again.');
        this.busy.set(false);
      },
    });
  }
}

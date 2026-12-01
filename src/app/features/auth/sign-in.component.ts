import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { environment } from '../../../environments/environment';
import { SEED_ACCOUNTS } from '../../core/auth/auth.mock';
import { SignInError } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Sign-in screen of the SuperAdmin Console (US09 scenario 1).
 *
 * The console has no public registration: every account is provisioned
 * internally, so the page only accepts credentials of an existing SuperAdmin.
 */
@Component({
  selector: 'app-sign-in',
  standalone: true,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Visible only while the seeded API is active, so testers can sign in fast. */
  readonly showDemoAccounts = environment.useMockApi;
  readonly demoAccounts = SEED_ACCOUNTS.filter(
    (entry) => entry.role === 'SUPER_ADMIN' || entry.account.email === 'ana.parking@spotgo.pe',
  );

  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  readonly submitting = signal(false);
  readonly showPassword = signal(false);
  readonly error = signal<SignInError | null>(null);

  togglePasswordVisibility(): void {
    this.showPassword.update((visible) => !visible);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.error.set(null);
    this.submitting.set(true);

    this.auth.signIn({ email, password }).subscribe((result) => {
      this.submitting.set(false);

      if (!result.ok) {
        this.error.set(result.error);
        return;
      }

      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/overview';
      void this.router.navigateByUrl(returnUrl);
    });
  }

  /** Message of a field error; empty when the control has no visible error. */
  fieldError(control: 'email' | 'password'): string {
    const errors = this.form.controls[control].errors;
    if (!errors) {
      return '';
    }
    if (errors['required']) {
      return control === 'email' ? 'Email is required.' : 'Password is required.';
    }
    if (errors['email']) {
      return 'Enter a valid email address.';
    }
    return '';
  }

  messageFor(error: SignInError | null): string {
    switch (error) {
      case 'INVALID_INPUT':
        return 'Enter your email and password.';
      case 'INVALID_CREDENTIALS':
        return 'Incorrect email or password.';
      case 'FORBIDDEN':
        return 'This console only accepts SuperAdmin accounts. Sign in with a provisioned SuperAdmin account.';
      case 'NETWORK':
        return 'The service could not be reached. Please try again.';
      default:
        return '';
    }
  }
}

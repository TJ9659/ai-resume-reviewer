import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, getErrorMessage } from '../../../core/services/auth';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  readonly returnUrl = input<string>();

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  readonly submitting = signal(false);
  readonly errorMessage = signal('');
  readonly needsConfirmation = signal(false);
  readonly confirmationSent = signal(false);

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();

    this.submitting.set(true);
    this.errorMessage.set('');
    this.needsConfirmation.set(false);
    this.confirmationSent.set(false);

    this.auth.login(email, password).subscribe({
      next: () => this.router.navigateByUrl(this.safeReturnUrl()),
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.errorMessage.set(getErrorMessage(error));
        this.needsConfirmation.set(error.error?.code === 'EMAIL_NOT_VERIFIED');
      },
    });
  }

  private safeReturnUrl() {
    const url = this.returnUrl();
    if (url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login')) return url;
    return '/dashboard';
  }

  resendConfirmation() {
    this.auth.resendVerification(this.form.getRawValue().email).subscribe({
      next: () => this.confirmationSent.set(true),
      error: (error: HttpErrorResponse) => this.errorMessage.set(getErrorMessage(error)),
    });
  }
}

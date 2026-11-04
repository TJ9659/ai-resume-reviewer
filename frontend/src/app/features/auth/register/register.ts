import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, getErrorMessage } from '../../../core/services/auth';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly submitting = signal(false);
  readonly errorMessage = signal('');
  readonly showPassword = signal(false);
  readonly registered = signal(false);
  readonly resent = signal(false);

  togglePassword() {
    this.showPassword.update((shown) => !shown);
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();

    this.submitting.set(true);
    this.errorMessage.set('');

    this.auth.register(email, password).subscribe({
      next: () => this.registered.set(true),
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.errorMessage.set(getErrorMessage(error));
      },
    });
  }

  resend() {
    this.auth.resendVerification(this.form.getRawValue().email).subscribe({
      next: () => this.resent.set(true),
      error: (error: HttpErrorResponse) => this.errorMessage.set(getErrorMessage(error)),
    });
  }
}

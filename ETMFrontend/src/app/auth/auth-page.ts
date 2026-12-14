import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { PasswordInput } from '../shared/password-input';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const passwordValidators = [
  Validators.required,
  Validators.minLength(12),
  Validators.maxLength(72),
  Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/),
];

@Component({
  selector: 'app-auth-page',
  imports: [ReactiveFormsModule, RouterLink, PasswordInput],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  readonly mode = signal<AuthMode>('login');
  readonly busy = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });
  readonly registerForm = this.formBuilder.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', passwordValidators],
  });
  readonly forgotForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    newPassword: ['', passwordValidators],
    confirmPassword: ['', [Validators.required]],
  });
  readonly resetForm = this.formBuilder.nonNullable.group({
    password: ['', passwordValidators],
    confirmPassword: ['', [Validators.required]],
  });
  private resetToken = '';

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      const mode = data['mode'];
      if (mode === 'login' || mode === 'register' || mode === 'forgot' || mode === 'reset') {
        this.mode.set(mode);
      }
      this.errorMessage.set('');
      this.successMessage.set('');
      this.resetToken = this.route.snapshot.queryParamMap.get('token') ?? '';
    });

    const queryParams = this.route.snapshot.queryParamMap;
    if (queryParams.has('registered')) {
      this.toasts.success('Account created. Sign in with your new credentials.');
    } else if (queryParams.has('passwordReset')) {
      this.toasts.success('Password updated. Sign in with your new password.');
    } else if (queryParams.has('passwordChanged')) {
      this.toasts.success('Password changed. Sign in with your new password.');
    } else if (queryParams.has('logoutFailed')) {
      this.toasts.error('Could not confirm sign out. Your local session was cleared.');
    } else if (queryParams.has('unavailable')) {
      this.toasts.error('Could not reach the API. Confirm the backend is running.');
    }
  }

  submitLogin(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.runRequest(
      this.auth.login(this.loginForm.getRawValue().email, this.loginForm.getRawValue().password),
      () => this.router.navigateByUrl('/dashboard'),
    );
  }

  submitRegistration(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    const form = this.registerForm.getRawValue();
    this.runRequest(this.auth.register(form.fullName, form.email, form.password), () =>
      this.router.navigate(['/login'], { queryParams: { registered: '1' } }),
    );
  }

  submitForgotPassword(): void {
    if (
      this.forgotForm.invalid ||
      this.forgotForm.controls.newPassword.value !== this.forgotForm.controls.confirmPassword.value
    ) {
      this.forgotForm.markAllAsTouched();
      if (
        this.forgotForm.controls.newPassword.value !==
        this.forgotForm.controls.confirmPassword.value
      ) {
        this.errorMessage.set('The passwords do not match.');
      }
      return;
    }
    const form = this.forgotForm.getRawValue();
    this.runRequest(this.auth.requestPasswordReset(form.email, form.newPassword), () =>
      this.router.navigate(['/login'], { queryParams: { passwordReset: '1' } }),
    );
  }

  submitResetPassword(): void {
    if (!this.resetToken) {
      this.errorMessage.set('This password reset link is invalid or missing its token.');
      return;
    }
    if (
      this.resetForm.invalid ||
      this.resetForm.controls.password.value !== this.resetForm.controls.confirmPassword.value
    ) {
      this.resetForm.markAllAsTouched();
      if (
        this.resetForm.controls.password.value !== this.resetForm.controls.confirmPassword.value
      ) {
        this.errorMessage.set('The passwords do not match.');
      }
      return;
    }
    this.runRequest(
      this.auth.resetPassword(this.resetToken, this.resetForm.controls.password.value),
      () => this.router.navigate(['/login'], { queryParams: { passwordReset: '1' } }),
    );
  }

  private runRequest<T>(request: Observable<T>, onSuccess: (value: T) => void): void {
    this.busy.set(true);
    this.errorMessage.set('');
    request.subscribe({
      next: onSuccess,
      error: (error: unknown) => {
        this.toasts.error(this.getErrorMessage(error));
        this.busy.set(false);
      },
      complete: () => this.busy.set(false),
    });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (Array.isArray(message)) return message.join(' ');
      if (typeof message === 'string') return message;
      if (error.status === 0) return 'Cannot connect to the API. Make sure the backend is running.';
    }
    return 'Something went wrong. Please try again.';
  }
}

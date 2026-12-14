import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { PasswordInput } from '../shared/password-input';

const passwordValidators = [
  Validators.required,
  Validators.minLength(12),
  Validators.maxLength(72),
  Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/),
];

@Component({
  selector: 'app-account-page',
  imports: [ReactiveFormsModule, PasswordInput],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class AccountPage {
  private readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  readonly busy = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly user = this.auth.currentUser;
  readonly passwordForm = this.formBuilder.nonNullable.group({
    currentPassword: ['', [Validators.required, Validators.maxLength(72)]],
    newPassword: ['', passwordValidators],
    confirmPassword: ['', [Validators.required]],
  });

  changePassword(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (
      this.passwordForm.invalid ||
      this.passwordForm.controls.newPassword.value !== this.passwordForm.controls.confirmPassword.value
    ) {
      this.passwordForm.markAllAsTouched();
      if (this.passwordForm.controls.newPassword.value !== this.passwordForm.controls.confirmPassword.value) {
        this.errorMessage.set('The new passwords do not match.');
      }
      return;
    }

    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.busy.set(true);
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: (message) => {
        this.toasts.success(message);
        this.busy.set(false);
        void this.router.navigate(['/login'], { queryParams: { passwordChanged: '1' } });
      },
      error: (error: unknown) => {
        this.toasts.error(this.getErrorMessage(error));
        this.busy.set(false);
      },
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

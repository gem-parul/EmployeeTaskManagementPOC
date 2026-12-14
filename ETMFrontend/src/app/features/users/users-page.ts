import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { WorkApiService } from '../../core/work-api.service';
import { DepartmentRecord, UserRecord } from '../../core/work.models';
import { PasswordInput } from '../../shared/password-input';
import { UserRole } from '../../core/auth.models';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'app-users-page',
  imports: [ReactiveFormsModule, PasswordInput],
  templateUrl: './users-page.html',
})
export class UsersPage {
  private readonly api = inject(WorkApiService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly users = signal<UserRecord[]>([]);
  readonly editingUser = signal<UserRecord | null>(null);
  readonly departments = signal<DepartmentRecord[]>([]);
  readonly search = signal('');
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly currentUserId = this.auth.currentUser()?.id ?? '';
  readonly roleOptions: readonly UserRole[] = ['Admin', 'Manager', 'Employee'];
  readonly roleFilter = signal<UserRole | 'All'>('All');
  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [
      Validators.required,
      Validators.minLength(12),
      Validators.maxLength(72),
      Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/),
    ]],
    roles: this.fb.nonNullable.control<UserRole[]>(['Employee'], [Validators.required, Validators.minLength(1)]),
    departmentId: [''],
  });
  readonly editForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    roles: this.fb.nonNullable.control<UserRole[]>(['Employee'], [Validators.required, Validators.minLength(1)]),
    departmentId: [''],
    status: ['Active', Validators.required],
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    const roleFilter = this.roleFilter();
    this.api.users({
      limit: 100,
      search: this.search(),
      role: roleFilter === 'All' ? undefined : roleFilter,
    }).subscribe({
      next: (result) => {
        this.users.set(result.items);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    this.api.departments({ limit: 100, status: 'Active' }).subscribe({
      next: (result) => this.departments.set(result.items),
      error: () => this.errorMessage.set('Could not load department choices. Refresh and try again.'),
    });
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleRole(controlName: 'roles', role: UserRole, editing = false): void {
    const control = editing ? this.editForm.controls.roles : this.form.controls.roles;
    const selected = control.value;
    const next = selected.includes(role)
      ? selected.filter((item) => item !== role)
      : [...selected, role];
    control.setValue(next);
    control.markAsDirty();
  }

  createUser(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const input = {
      fullName: value.fullName.trim(),
      email: value.email.trim(),
      password: value.password,
      roles: value.roles,
      ...(value.roles.includes('Employee') && value.departmentId ? { departmentId: value.departmentId } : {}),
    };
    this.saving.set(true);
    this.api.create<UserRecord>('/users', input).subscribe({
      next: () => {
        this.toasts.success('User created.');
        this.form.reset({ fullName: '', email: '', password: '', roles: ['Employee'], departmentId: '' });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  toggleStatus(user: UserRecord): void {
    const status = user.status === 'Active' ? 'Inactive' : 'Active';
    this.api.update<UserRecord>(`/users/${encodeURIComponent(user._id)}`, { status }).subscribe({
      next: () => {
        this.toasts.success(`${user.fullName} is now ${status.toLowerCase()}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  editUser(user: UserRecord): void {
    this.editingUser.set(user);
    this.editForm.setValue({
      fullName: user.fullName,
      email: user.email,
      roles: user.roles?.length ? user.roles : [user.role],
      departmentId: user.departmentId ?? '',
      status: user.status,
    });
  }

  saveUser(): void {
    const user = this.editingUser();
    if (!user || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    const value = this.editForm.getRawValue();
    const input = {
      fullName: value.fullName.trim(),
      email: value.email.trim(),
      roles: value.roles,
      status: value.status,
      departmentId: value.roles.includes('Employee')
        ? (value.departmentId || null)
        : null,
    };
    this.saving.set(true);
    this.api.update<UserRecord>(`/users/${encodeURIComponent(user._id)}`, input).subscribe({
      next: () => {
        this.editingUser.set(null);
        this.toasts.success('User details updated.');
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  private fail(error: unknown, isSaving = false): void {
    this.toasts.error(this.describeError(error));
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (Array.isArray(message)) return message.join(' ');
      if (typeof message === 'string') return message;
      if (error.status === 0) return 'Cannot reach the API. Check the backend connection.';
    }
    return 'The user request could not be completed.';
  }
}

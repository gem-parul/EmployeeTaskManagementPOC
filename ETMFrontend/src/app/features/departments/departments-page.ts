import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { WorkApiService } from '../../core/work-api.service';
import { DepartmentRecord, UserRecord } from '../../core/work.models';

@Component({
  selector: 'app-departments-page',
  imports: [ReactiveFormsModule],
  templateUrl: './departments-page.html',
})
export class DepartmentsPage {
  private readonly api = inject(WorkApiService);
  private readonly fb = inject(FormBuilder);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly departments = signal<DepartmentRecord[]>([]);
  readonly editingDepartment = signal<DepartmentRecord | null>(null);
  readonly managers = signal<UserRecord[]>([]);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    code: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(20)]],
    description: ['', Validators.maxLength(500)],
    managerId: [''],
  });
  readonly editForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    code: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(20)]],
    description: ['', Validators.maxLength(500)],
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.departments({ limit: 100 }).subscribe({
      next: (result) => {
        this.departments.set(result.items);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    this.api.users({ limit: 100 }).subscribe({
      next: (result) => this.managers.set(result.items.filter((user) => user.role === 'Manager' && user.status === 'Active')),
      error: () => this.errorMessage.set('Could not load manager choices. Refresh and try again.'),
    });
  }

  createDepartment(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.api.create<DepartmentRecord>('/departments', {
      name: value.name.trim(),
      code: value.code.trim().toUpperCase(),
      description: value.description.trim(),
      ...(value.managerId ? { managerId: value.managerId } : {}),
    }).subscribe({
      next: () => {
        this.successMessage.set('Department created.');
        this.form.reset({ name: '', code: '', description: '', managerId: '' });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  assignManager(department: DepartmentRecord, event: Event): void {
    const managerId = (event.target as HTMLSelectElement).value;
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, {
      managerId: managerId || null,
    }).subscribe({
      next: () => {
        this.successMessage.set('Department manager assignment updated.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  toggleStatus(department: DepartmentRecord): void {
    const status = department.status === 'Active' ? 'Inactive' : 'Active';
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, { status }).subscribe({
      next: () => {
        this.successMessage.set(`Department ${status.toLowerCase()}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  editDepartment(department: DepartmentRecord): void {
    this.editingDepartment.set(department);
    this.editForm.setValue({
      name: department.name,
      code: department.code,
      description: department.description ?? '',
    });
  }

  saveDepartment(): void {
    const department = this.editingDepartment();
    if (!department || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    const value = this.editForm.getRawValue();
    this.saving.set(true);
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, {
      name: value.name.trim(),
      code: value.code.trim().toUpperCase(),
      description: value.description.trim(),
    }).subscribe({
      next: () => {
        this.editingDepartment.set(null);
        this.successMessage.set('Department details updated.');
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  private fail(error: unknown, isSaving = false): void {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      this.errorMessage.set(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : 'The department request failed.');
    } else {
      this.errorMessage.set('The department request failed.');
    }
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }
}

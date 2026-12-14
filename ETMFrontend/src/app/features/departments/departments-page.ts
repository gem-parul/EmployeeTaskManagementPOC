import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { WorkApiService } from '../../core/work-api.service';
import { Router } from '@angular/router';
import { ToastService } from '../../core/toast.service';
import { DepartmentRecord, UserRecord } from '../../core/work.models';
import { LucideBan, LucideEye, LucidePencil, LucideUserPlus, LucideUsers, LucideX, LucideSearch } from '@lucide/angular';

@Component({
  selector: 'app-departments-page',
  imports: [ReactiveFormsModule, LucideBan, LucideEye, LucidePencil, LucideUserPlus, LucideUsers, LucideX, LucideSearch],
  templateUrl: './departments-page.html',
})
export class DepartmentsPage {
  private readonly api = inject(WorkApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly departments = signal<DepartmentRecord[]>([]);
  readonly editingDepartment = signal<DepartmentRecord | null>(null);
  readonly managers = signal<UserRecord[]>([]);
  readonly employees = signal<UserRecord[]>([]);
  readonly search = signal('');
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly viewDepartment = signal<DepartmentRecord | null>(null);
  readonly assignmentDepartment = signal<DepartmentRecord | null>(null);
  readonly assignmentMode = signal<'manager' | 'employees'>('employees');
  readonly managerSearch = signal('');
  readonly employeeSearch = signal('');
  readonly selectedEmployeeIds = signal<string[]>([]);
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    code: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(20)]],
    description: ['', Validators.maxLength(500)],
    managerIds: this.fb.nonNullable.control<string[]>([]),
  });
  readonly editForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    code: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(20)]],
    description: ['', Validators.maxLength(500)],
  });

  constructor() {
    this.load();
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  openView(department: DepartmentRecord): void {
    void this.router.navigate(['/departments', department._id]);
  }

  openAssignment(department: DepartmentRecord, mode: 'manager' | 'employees'): void {
    this.assignmentDepartment.set(department);
    this.assignmentMode.set(mode);
    this.managerSearch.set('');
    this.employeeSearch.set('');
    this.selectedManagerIds.set(mode === 'manager' ? (department.managerIds ?? []) : []);
    this.selectedEmployeeIds.set(
      mode === 'employees'
        ? this.employees().filter((employee) => employee.departmentId === department._id).map((employee) => employee._id)
        : [],
    );
  }

  closeAssignment(): void {
    this.assignmentDepartment.set(null);
  }

  filteredManagers(): UserRecord[] {
    const query = this.managerSearch().trim().toLowerCase();
    return this.managers().filter((manager) =>
      !query || manager.fullName.toLowerCase().includes(query) || manager.email.toLowerCase().includes(query),
    );
  }

  filteredEmployees(): UserRecord[] {
    const query = this.employeeSearch().trim().toLowerCase();
    return this.employees().filter((employee) =>
      !query || employee.fullName.toLowerCase().includes(query) || employee.email.toLowerCase().includes(query),
    );
  }

  managerName(department: DepartmentRecord): string {
    const ids = department.managerIds ?? [];
    const names = ids
      .map((id) => this.managers().find((manager) => manager._id === id)?.fullName)
      .filter((name): name is string => Boolean(name));
    return names.length ? names.join(', ') : 'Unassigned';
  }

  assignedEmployees(department: DepartmentRecord): UserRecord[] {
    return this.employees().filter((employee) => employee.departmentId === department._id);
  }

  employeePreview(department: DepartmentRecord): string {
    const names = this.assignedEmployees(department).slice(0, 2).map((employee) => employee.fullName);
    return names.length ? names.join(', ') : 'No employees';
  }

  toggleEmployeeSelection(employeeId: string): void {
    const selected = this.selectedEmployeeIds();
    this.selectedEmployeeIds.set(
      selected.includes(employeeId)
        ? selected.filter((id) => id !== employeeId)
        : [...selected, employeeId],
    );
  }

  saveAssignment(): void {
    const department = this.assignmentDepartment();
    if (!department) return;
    this.saving.set(true);
    const input = this.assignmentMode() === 'manager'
      ? { managerIds: this.selectedManagerIds() }
      : { employeeIds: this.selectedEmployeeIds() };
    this.api.update<DepartmentRecord>(
      `/departments/${encodeURIComponent(department._id)}`,
      input,
    ).subscribe({
      next: () => {
        this.toasts.success(
          this.assignmentMode() === 'manager'
            ? 'Department manager updated.'
            : 'Department employees updated.',
        );
        this.assignmentDepartment.set(null);
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  readonly selectedManagerId = signal('');
  readonly selectedManagerIds = signal<string[]>([]);

  setManagerSelection(event: Event): void {
    this.selectedManagerId.set((event.target as HTMLSelectElement).value);
  }

  toggleManagerSelection(managerId: string): void {
    const selected = this.selectedManagerIds();
    this.selectedManagerIds.set(
      selected.includes(managerId)
        ? selected.filter((id) => id !== managerId)
        : [...selected, managerId],
    );
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.departments({ limit: 100, search: this.search() }).subscribe({
      next: (result) => {
        this.departments.set(result.items);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    this.api.users({ limit: 100, role: 'Manager', status: 'Active' }).subscribe({
      next: (result) => this.managers.set(result.items),
      error: () => this.toasts.error('Could not load manager choices. Refresh and try again.'),
    });
    this.api.users({ limit: 100, role: 'Employee', status: 'Active' }).subscribe({
      next: (result) => this.employees.set(result.items),
      error: () => this.toasts.error('Could not load employee choices. Refresh and try again.'),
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
      managerIds: value.managerIds,
    }).subscribe({
      next: () => {
        this.toasts.success('Department created.');
        this.form.reset({ name: '', code: '', description: '', managerIds: [] });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  assignManager(department: DepartmentRecord, event: Event): void {
    const managerId = (event.target as HTMLSelectElement).value;
    const managerIds = managerId
      ? [...new Set([...(department.managerIds ?? []), managerId])]
      : [];
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, {
      managerIds,
    }).subscribe({
      next: () => {
        this.toasts.success('Department manager assignment updated.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  assignEmployee(department: DepartmentRecord, event: Event): void {
    const employeeId = (event.target as HTMLSelectElement).value;
    if (!employeeId) return;
    this.api.update<UserRecord>(`/users/${encodeURIComponent(employeeId)}`, {
      departmentId: department._id,
    }).subscribe({
      next: () => {
        this.toasts.success('Employee assigned to department.');
        (event.target as HTMLSelectElement).value = '';
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  employeeCount(departmentId: string): number {
    return this.employees().filter((employee) =>
      employee.departmentId === departmentId,
    ).length;
  }

  toggleStatus(department: DepartmentRecord): void {
    const status = department.status === 'Active' ? 'Inactive' : 'Active';
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, { status }).subscribe({
      next: () => {
        this.toasts.success(`Department ${status.toLowerCase()}.`);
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
        this.toasts.success('Department details updated.');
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
      this.toasts.error('The department request failed.');
      return;
    }
    this.toasts.error(this.errorMessage());
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }
}

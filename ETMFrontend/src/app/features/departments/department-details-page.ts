import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideSearch, LucideUserPlus, LucideUsers } from '@lucide/angular';
import { ToastService } from '../../core/toast.service';
import { WorkApiService } from '../../core/work-api.service';
import { DepartmentRecord, ProjectRecord, UserRecord } from '../../core/work.models';

@Component({
  selector: 'app-department-details-page',
  imports: [DatePipe, RouterLink, LucideArrowLeft, LucideSearch, LucideUserPlus, LucideUsers],
  templateUrl: './department-details-page.html',
})
export class DepartmentDetailsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(WorkApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly department = signal<DepartmentRecord | null>(null);
  readonly managers = signal<UserRecord[]>([]);
  readonly employees = signal<UserRecord[]>([]);
  readonly projects = signal<ProjectRecord[]>([]);
  readonly managerSearch = signal('');
  readonly employeeSearch = signal('');
  readonly selectedManagerId = signal('');
  readonly selectedManagerIds = signal<string[]>([]);
  readonly selectedEmployeeIds = signal<string[]>([]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (id) this.load(id);
    });
  }

  load(id: string): void {
    this.loading.set(true);
    this.api.department(id).subscribe({
      next: (department) => {
        this.department.set(department);
        this.selectedManagerIds.set(department.managerIds ?? []);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    this.api.projects({ limit: 100, departmentId: id }).subscribe({
      next: (result) => this.projects.set(result.items),
      error: (error: unknown) => this.fail(error),
    });
    this.api.users({ limit: 100, role: 'Manager', status: 'Active' }).subscribe({
      next: (result) => this.managers.set(result.items),
      error: (error: unknown) => this.fail(error),
    });
    this.api.users({ limit: 100, role: 'Employee', status: 'Active' }).subscribe({
      next: (result) => {
        this.employees.set(result.items);
        this.selectedEmployeeIds.set(result.items.filter((employee) => employee.departmentId === id).map((employee) => employee._id));
      },
      error: (error: unknown) => this.fail(error),
    });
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

  toggleEmployee(employeeId: string): void {
    const selected = this.selectedEmployeeIds();
    this.selectedEmployeeIds.set(selected.includes(employeeId)
      ? selected.filter((id) => id !== employeeId)
      : [...selected, employeeId]);
  }

  toggleManager(managerId: string): void {
    const selected = this.selectedManagerIds();
    this.selectedManagerIds.set(
      selected.includes(managerId)
        ? selected.filter((id) => id !== managerId)
        : [...selected, managerId],
    );
  }

  saveAssignments(): void {
    const department = this.department();
    if (!department) return;
    this.saving.set(true);
    this.api.update<DepartmentRecord>(`/departments/${encodeURIComponent(department._id)}`, {
      managerIds: this.selectedManagerIds(),
      employeeIds: this.selectedEmployeeIds(),
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.success('Department assignments updated.');
        this.load(department._id);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error);
      },
    });
  }

  private fail(error: unknown): void {
    const message = error instanceof HttpErrorResponse
      ? (Array.isArray(error.error?.message) ? error.error.message.join(' ') : error.error?.message)
      : undefined;
    this.toasts.error(message || 'Could not load department details.');
    this.loading.set(false);
  }
}

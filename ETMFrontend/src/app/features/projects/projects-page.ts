import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { WorkApiService } from '../../core/work-api.service';
import { ToastService } from '../../core/toast.service';
import {
  DepartmentRecord,
  ProjectRecord,
  UserRecord,
} from '../../core/work.models';

interface MemberChoice {
  id: string;
  fullName: string;
  departmentId: string | null;
}

const projectTimelineValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const start = control.get('startDate')?.value;
  const target = control.get('targetDate')?.value;
  if (!start || !target) return null;
  return new Date(target).getTime() > new Date(start).getTime()
    ? null
    : { invalidTimeline: true };
};

@Component({
  selector: 'app-projects-page',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './projects-page.html',
})
export class ProjectsPage {
  private readonly api = inject(WorkApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly projects = signal<ProjectRecord[]>([]);
  readonly editingProject = signal<ProjectRecord | null>(null);
  readonly departments = signal<DepartmentRecord[]>([]);
  readonly members = signal<MemberChoice[]>([]);
  readonly managerDepartmentId = signal('');
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly search = signal('');
  readonly isAdmin = this.auth.currentUser()?.role === 'Admin';
  readonly canManage = this.isAdmin || this.auth.currentUser()?.role === 'Manager';
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    description: ['', Validators.maxLength(2000)],
    departmentId: ['', Validators.required],
    startDate: ['', Validators.required],
    targetDate: ['', Validators.required],
    memberIds: this.fb.nonNullable.control<string[]>([]),
    status: ['Planning', Validators.required],
  }, { validators: projectTimelineValidator });

  constructor() {
    this.load();
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.projects({ limit: 100, search: this.search() }).subscribe({
      next: (result) => {
        this.projects.set(result.items);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    if (this.isAdmin) {
      this.api.departments({ limit: 100, status: 'Active' }).subscribe({
        next: (result) => this.departments.set(result.items),
        error: (error: unknown) => this.fail(error),
      });
      this.api.users({ limit: 100, status: 'Active' }).subscribe({
        next: (result) => this.members.set(result.items
          .filter((user) => user.roles?.includes('Employee') ?? user.role === 'Employee')
          .map(this.toMemberChoice)),
        error: (error: unknown) => this.fail(error),
      });
    } else if (this.auth.currentUser()?.role === 'Manager') {
      this.api.dashboard().subscribe({
        next: (result) => {
          if ('teamPerformance' in result) {
            const managerData = result;
            this.managerDepartmentId.set(managerData.department.id);
            this.members.set(managerData.teamPerformance.map((member) => ({
              id: member.employeeId,
              fullName: member.fullName,
              departmentId: managerData.department.id,
            })));
            this.form.controls.departmentId.setValue(managerData.department.id);
          }
        },
        error: (error: unknown) => this.fail(error),
      });
    }
  }

  createProject(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const departmentId = this.isAdmin ? value.departmentId : this.managerDepartmentId();
    this.saving.set(true);
    const input = {
      name: value.name.trim(),
      description: value.description.trim(),
      departmentId,
      startDate: new Date(`${value.startDate}T00:00:00.000Z`).toISOString(),
      targetDate: new Date(`${value.targetDate}T00:00:00.000Z`).toISOString(),
      memberIds: value.memberIds,
      status: value.status,
    };
    const editingProject = this.editingProject();
    const request = editingProject
      ? this.api.update<ProjectRecord>(`/projects/${encodeURIComponent(editingProject._id)}`, input)
      : this.api.create<ProjectRecord>('/projects', { ...input, departmentId });
    request.subscribe({
      next: () => {
        this.toasts.success(this.editingProject() ? 'Project updated.' : 'Project created.');
        this.editingProject.set(null);
        this.form.reset({
          name: '',
          description: '',
          departmentId: departmentId,
          startDate: '',
          targetDate: '',
          memberIds: [],
          status: 'Planning',
        });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  editProject(project: ProjectRecord): void {
    this.editingProject.set(project);
    this.form.setValue({
      name: project.name,
      description: project.description ?? '',
      departmentId: project.departmentId,
      startDate: project.startDate.slice(0, 10),
      targetDate: project.targetDate.slice(0, 10),
      memberIds: project.memberIds,
      status: project.status,
    });
  }

  cancelEdit(): void {
    this.editingProject.set(null);
    this.form.reset({
      name: '',
      description: '',
      departmentId: this.managerDepartmentId(),
      startDate: '',
      targetDate: '',
      memberIds: [],
      status: 'Planning',
    });
  }

  departmentChanged(): void {
    const memberIds = new Set(this.availableMembers().map((member) => member.id));
    const selected = this.form.controls.memberIds.value.filter((id) => memberIds.has(id));
    this.form.controls.memberIds.setValue(selected);
  }

  toggleMember(memberId: string): void {
    const selected = this.form.controls.memberIds.value;
    this.form.controls.memberIds.setValue(
      selected.includes(memberId)
        ? selected.filter((id) => id !== memberId)
        : [...selected, memberId],
    );
    this.form.controls.memberIds.markAsDirty();
  }

  timelineProgress(project: ProjectRecord): number {
    const start = new Date(project.startDate).getTime();
    const end = new Date(project.targetDate).getTime();
    const now = Date.now();
    if (end <= start) return 0;
    return Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));
  }

  setStatus(project: ProjectRecord, event: Event): void {
    const status = (event.target as HTMLSelectElement).value;
    this.api.update<ProjectRecord>(`/projects/${encodeURIComponent(project._id)}`, { status }).subscribe({
      next: () => {
        this.toasts.success(`Project status changed to ${status}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  canEditProject(project: ProjectRecord): boolean {
    return this.isAdmin || project.ownerId === this.auth.currentUser()?.id;
  }

  archive(project: ProjectRecord): void {
    if (!window.confirm(`Archive “${project.name}”?`)) return;
    this.api.archive(`/projects/${encodeURIComponent(project._id)}`).subscribe({
      next: () => {
        this.toasts.success('Project archived.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  departmentName(id: string): string {
    return this.departments().find((department) => department._id === id)?.name ?? (this.managerDepartmentId() === id ? 'My department' : 'Department');
  }

  memberNames(ids: string[]): string {
    const names = ids
      .map((id) => this.members().find((member) => member.id === id)?.fullName)
      .filter((name): name is string => Boolean(name));
    return names.length ? names.join(', ') : 'No members assigned';
  }

  availableMembers(): MemberChoice[] {
    const departmentId = this.isAdmin ? this.form.controls.departmentId.value : this.managerDepartmentId();
    return this.members().filter((member) => member.departmentId === departmentId);
  }

  private readonly toMemberChoice = (user: UserRecord): MemberChoice => ({
    id: user._id,
    fullName: user.fullName,
    departmentId: user.departmentId,
  });

  private fail(error: unknown, isSaving = false): void {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      this.toasts.error(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : 'The project request failed.');
    } else {
      this.toasts.error('The project request failed.');
    }
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }
}

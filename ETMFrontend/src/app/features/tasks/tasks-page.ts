import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { WorkApiService } from '../../core/work-api.service';
import { ToastService } from '../../core/toast.service';
import {
  ProjectRecord,
  TaskCommentRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UserRecord,
} from '../../core/work.models';

interface MemberChoice {
  id: string;
  fullName: string;
  departmentId: string | null;
}

@Component({
  selector: 'app-tasks-page',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './tasks-page.html',
})
export class TasksPage {
  private readonly api = inject(WorkApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly tasks = signal<TaskRecord[]>([]);
  readonly editingTask = signal<TaskRecord | null>(null);
  readonly projects = signal<ProjectRecord[]>([]);
  readonly members = signal<MemberChoice[]>([]);
  readonly selectedTask = signal<TaskRecord | null>(null);
  readonly comments = signal<TaskCommentRecord[]>([]);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly canManage = this.auth.currentUser()?.role !== 'Employee';
  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    description: ['', Validators.maxLength(4000)],
    projectId: ['', Validators.required],
    assigneeId: ['', Validators.required],
    dueDate: ['', Validators.required],
    priority: ['Medium' as TaskPriority, Validators.required],
  });
  readonly commentForm = this.fb.nonNullable.group({
    body: ['', [Validators.required, Validators.maxLength(2000)]],
  });
  readonly taskStatuses: readonly TaskStatus[] = ['To Do', 'In Progress', 'Blocked', 'Completed'];
  readonly priorities: readonly TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.tasks({ limit: 100, sortBy: 'dueDate', sortOrder: 'asc' }).subscribe({
      next: (result) => {
        this.tasks.set(result.items);
        this.loading.set(false);
        const selected = this.selectedTask();
        if (selected) this.selectedTask.set(result.items.find((task) => task._id === selected._id) ?? null);
      },
      error: (error: unknown) => this.fail(error),
    });
    this.api.projects({ limit: 100 }).subscribe({
      next: (result) => {
        const owned = this.auth.currentUser()?.role === 'Manager'
          ? result.items.filter((project) => project.ownerId === this.auth.currentUser()?.id && project.status === 'Active')
          : result.items.filter((project) => project.status === 'Active');
        this.projects.set(owned);
      },
      error: (error: unknown) => this.fail(error),
    });
    if (this.canManage && this.auth.currentUser()?.role === 'Admin') {
      this.api.users({ limit: 100, status: 'Active' }).subscribe({
        next: (result) => this.members.set(result.items
          .filter((user) => user.roles?.includes('Employee') ?? user.role === 'Employee')
          .map(this.toMemberChoice)),
        error: (error: unknown) => this.fail(error),
      });
    } else if (this.canManage) {
      this.api.dashboard().subscribe({
        next: (result) => {
          if ('teamPerformance' in result) {
            const managerData = result;
            this.members.set(managerData.teamPerformance.map((member) => ({
              id: member.employeeId,
              fullName: member.fullName,
              departmentId: managerData.department.id,
            })));
          }
        },
        error: (error: unknown) => this.fail(error),
      });
    }
  }

  createTask(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    const input = {
      title: value.title.trim(),
      description: value.description.trim(),
      assigneeId: value.assigneeId,
      dueDate: new Date(`${value.dueDate}T23:59:59.999Z`).toISOString(),
      priority: value.priority,
    };
    const editingTask = this.editingTask();
    const request = editingTask
      ? this.api.update<TaskRecord>(`/tasks/${encodeURIComponent(editingTask._id)}`, input)
      : this.api.create<TaskRecord>('/tasks', { ...input, projectId: value.projectId });
    request.subscribe({
      next: () => {
        this.toasts.success(editingTask ? 'Task updated.' : 'Task assigned.');
        this.editingTask.set(null);
        this.form.reset({ title: '', description: '', projectId: '', assigneeId: '', dueDate: '', priority: 'Medium' });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  editTask(task: TaskRecord): void {
    this.editingTask.set(task);
    this.form.setValue({
      title: task.title,
      description: task.description ?? '',
      projectId: task.projectId,
      assigneeId: task.assigneeId,
      dueDate: task.dueDate.slice(0, 10),
      priority: task.priority,
    });
  }

  cancelEdit(): void {
    this.editingTask.set(null);
    this.form.reset({ title: '', description: '', projectId: '', assigneeId: '', dueDate: '', priority: 'Medium' });
  }

  setStatus(task: TaskRecord, event: Event): void {
    const status = (event.target as HTMLSelectElement).value as TaskStatus;
    this.api.updateTaskStatus(task._id, status).subscribe({
      next: () => {
        this.toasts.success('Task status updated.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  archive(task: TaskRecord): void {
    if (!window.confirm(`Archive “${task.title}”?`)) return;
    this.api.archive(`/tasks/${encodeURIComponent(task._id)}`).subscribe({
      next: () => {
        this.toasts.success('Task archived.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  openComments(task: TaskRecord): void {
    this.selectedTask.set(task);
    this.errorMessage.set('');
    this.api.comments(task._id).subscribe({
      next: (result) => this.comments.set(result.items),
      error: (error: unknown) => this.fail(error),
    });
  }

  addComment(): void {
    const task = this.selectedTask();
    if (!task || this.commentForm.invalid) {
      this.commentForm.markAllAsTouched();
      return;
    }
    const body = this.commentForm.controls.body.value.trim();
    this.api.addComment(task._id, body).subscribe({
      next: () => {
        this.commentForm.reset({ body: '' });
        this.openComments(task);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  closeComments(): void {
    this.selectedTask.set(null);
    this.comments.set([]);
  }

  projectName(id: string): string {
    return this.projects().find((project) => project._id === id)?.name ?? 'Project';
  }

  assigneeName(id: string): string {
    return this.members().find((member) => member.id === id)?.fullName ?? 'Team member';
  }

  taskAssignees(): MemberChoice[] {
    const projectId = this.form.controls.projectId.value;
    const departmentId = this.projects().find((project) => project._id === projectId)?.departmentId;
    return this.members().filter((member) => member.departmentId === departmentId);
  }

  projectChanged(): void {
    const eligibleIds = new Set(this.taskAssignees().map((member) => member.id));
    if (!eligibleIds.has(this.form.controls.assigneeId.value)) {
      this.form.controls.assigneeId.setValue('');
    }
  }

  canEditTask(task: TaskRecord): boolean {
    const user = this.auth.currentUser();
    return user?.role === 'Admin' || (user?.role === 'Manager' && task.assignedById === user.id);
  }

  private readonly toMemberChoice = (user: UserRecord): MemberChoice => ({
    id: user._id,
    fullName: user.fullName,
    departmentId: user.departmentId,
  });

  private fail(error: unknown, isSaving = false): void {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      this.toasts.error(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : 'The task request failed.');
    } else {
      this.toasts.error('The task request failed.');
    }
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }
}

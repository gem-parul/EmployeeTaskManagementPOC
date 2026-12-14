import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { WorkApiService } from '../../core/work-api.service';
import { ToastService } from '../../core/toast.service';
import { DepartmentRecord, StatusMetric } from '../../core/work.models';

@Component({
  selector: 'app-reports-page',
  imports: [FormsModule],
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private readonly api = inject(WorkApiService);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastService);
  readonly isAdmin = this.auth.currentUser()?.role === 'Admin';
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly taskMetrics = signal<StatusMetric[]>([]);
  readonly departmentMetrics = signal<Array<DepartmentRecord & { employeeCount: number }>>([]);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  fromDate = '';
  toDate = '';

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.taskReport().subscribe({
      next: (metrics) => {
        this.taskMetrics.set(metrics);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    if (this.isAdmin) {
      this.api.departmentReport().subscribe({
        next: (metrics) => this.departmentMetrics.set(metrics),
        error: (error: unknown) => this.fail(error),
      });
    }
  }

  get taskCount(): number {
    return this.taskMetrics().reduce((total, item) => total + item.count, 0);
  }

  exportCsv(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.fromDate && this.toDate && this.fromDate >= this.toDate) {
      this.toasts.error('The end date must be after the start date.');
      return;
    }
    this.exporting.set(true);
    this.api.exportTasks(this.fromDate || undefined, this.toDate || undefined).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'task-report.csv';
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
        this.toasts.success('Task report downloaded.');
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  metricPercent(count: number): number {
    return this.taskCount ? Math.round((count / this.taskCount) * 100) : 0;
  }

  private fail(error: unknown, isExporting = false): void {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      this.toasts.error(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : 'The report request failed.');
    } else {
      this.toasts.error('The report request failed.');
    }
    this.loading.set(false);
    if (isExporting) this.exporting.set(false);
  }
}

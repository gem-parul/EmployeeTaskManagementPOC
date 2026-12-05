import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { WorkApiService } from '../core/work-api.service';
import {
  AdminDashboardData,
  EmployeeDashboardData,
  ManagerDashboardData,
} from '../core/work.models';

type DashboardData = AdminDashboardData | ManagerDashboardData | EmployeeDashboardData;

@Component({
  selector: 'app-overview-page',
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './overview-page.html',
})
export class OverviewPage {
  private readonly api = inject(WorkApiService);
  private readonly auth = inject(AuthService);
  readonly user = this.auth.currentUser;
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly dashboard = signal<DashboardData | null>(null);
  readonly adminData = computed(() => {
    const data = this.dashboard();
    return data && 'totalEmployees' in data ? data : null;
  });
  readonly managerData = computed(() => {
    const data = this.dashboard();
    return data && 'teamProgress' in data ? data : null;
  });
  readonly employeeData = computed(() => {
    const data = this.dashboard();
    return data && 'performanceSummary' in data ? data : null;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.dashboard().subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(this.describeError(error));
        this.loading.set(false);
      },
    });
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (typeof message === 'string') return message;
      if (error.status === 0) return 'Cannot reach the API. Check the backend connection.';
    }
    return 'Dashboard data could not be loaded. Please try again.';
  }
}

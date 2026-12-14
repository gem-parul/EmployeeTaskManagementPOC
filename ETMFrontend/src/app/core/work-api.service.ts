import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from './auth.models';
import {
  AdminDashboardData,
  DepartmentRecord,
  EmployeeDashboardData,
  ManagerDashboardData,
  PageResult,
  ProjectRecord,
  ReviewRecord,
  StatusMetric,
  TaskCommentRecord,
  TaskRecord,
  UserRecord,
} from './work.models';

export interface ListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  role?: 'Admin' | 'Manager' | 'Employee';
  departmentId?: string;
}

@Injectable({ providedIn: 'root' })
export class WorkApiService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  dashboard(): Observable<AdminDashboardData | ManagerDashboardData | EmployeeDashboardData> {
    return this.get('/dashboard');
  }

  users(query: ListQuery = {}): Observable<PageResult<UserRecord>> {
    return this.list('/users', query);
  }

  departments(query: ListQuery = {}): Observable<PageResult<DepartmentRecord>> {
    return this.list('/departments', query);
  }

  department(id: string): Observable<DepartmentRecord> {
    return this.get(`/departments/${encodeURIComponent(id)}`);
  }

  projects(query: ListQuery = {}): Observable<PageResult<ProjectRecord>> {
    return this.list('/projects', query);
  }

  tasks(query: ListQuery = {}): Observable<PageResult<TaskRecord>> {
    return this.list('/tasks', query);
  }

  reviews(query: ListQuery = {}): Observable<PageResult<ReviewRecord>> {
    return this.list('/reviews', query);
  }

  comments(taskId: string): Observable<PageResult<TaskCommentRecord>> {
    return this.list(`/tasks/${encodeURIComponent(taskId)}/comments`, { limit: 50, sortOrder: 'asc' });
  }

  create<T>(path: string, input: object): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(`${this.baseUrl}${path}`, input)
      .pipe(map(({ data }) => data));
  }

  update<T>(path: string, input: object): Observable<T> {
    return this.http
      .patch<ApiResponse<T>>(`${this.baseUrl}${path}`, input)
      .pipe(map(({ data }) => data));
  }

  archive(path: string): Observable<{ message: string }> {
    return this.http
      .delete<ApiResponse<{ message: string }>>(`${this.baseUrl}${path}`)
      .pipe(map(({ data }) => data));
  }

  updateTaskStatus(taskId: string, status: string): Observable<TaskRecord> {
    return this.update(`/tasks/${encodeURIComponent(taskId)}/status`, { status });
  }

  addComment(taskId: string, body: string): Observable<TaskCommentRecord> {
    return this.create(`/tasks/${encodeURIComponent(taskId)}/comments`, { body });
  }

  markNotificationRead(notificationId: string): Observable<unknown> {
    return this.update(`/notifications/${encodeURIComponent(notificationId)}/read`, {});
  }

  taskReport(): Observable<StatusMetric[]> {
    return this.get('/reports/tasks');
  }

  departmentReport(): Observable<Array<DepartmentRecord & { employeeCount: number }>> {
    return this.get('/reports/departments');
  }

  exportTasks(from?: string, to?: string): Observable<Blob> {
    let params = new HttpParams();
    if (from) params = params.set('from', new Date(`${from}T00:00:00.000Z`).toISOString());
    if (to) params = params.set('to', new Date(`${to}T23:59:59.999Z`).toISOString());
    return this.http.get(`${this.baseUrl}/reports/tasks/export`, {
      params,
      responseType: 'blob',
    });
  }

  private list<T>(path: string, query: ListQuery): Observable<PageResult<T>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http
      .get<ApiResponse<PageResult<T>>>(`${this.baseUrl}${path}`, { params })
      .pipe(map(({ data }) => data));
  }

  private get<T>(path: string): Observable<T> {
    return this.http
      .get<ApiResponse<T>>(`${this.baseUrl}${path}`)
      .pipe(map(({ data }) => data));
  }
}

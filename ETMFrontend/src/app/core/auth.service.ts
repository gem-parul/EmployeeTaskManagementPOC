import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AccessTokenResponse,
  ApiResponse,
  AuthUser,
  LoginResponse,
  UserRole,
} from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly baseUrl = `${environment.apiUrl}/auth`;
  private accessToken: string | null = null;
  private refreshRequest: Observable<string> | null = null;
  readonly currentUser = signal<AuthUser | null>(null);

  constructor(private readonly http: HttpClient) {}

  login(email: string, password: string): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<LoginResponse>>(
        `${this.baseUrl}/login`,
        { email, password },
        { withCredentials: true },
      )
      .pipe(
        map(({ data }) => {
          this.accessToken = data.accessToken;
          this.currentUser.set(data.user);
          return data.user;
        }),
      );
  }

  register(fullName: string, email: string, password: string): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/register`, {
        fullName,
        email,
        password,
      })
      .pipe(map(({ data }) => data.user));
  }

  switchRole(role: UserRole): Observable<AuthUser> {
    return this.http
      .get<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/me`, {
        headers: { 'X-Active-Role': role },
      })
      .pipe(map(({ data }) => data.user), tap((user) => this.currentUser.set(user)));
  }

  requestPasswordReset(email: string, newPassword?: string): Observable<string> {
    return this.http
      .post<ApiResponse<{ message: string }>>(`${this.baseUrl}/forgot-password`, {
        email,
        ...(newPassword ? { newPassword } : {}),
      })
      .pipe(map(({ data }) => data.message));
  }

  resetPassword(token: string, newPassword: string): Observable<string> {
    return this.http
      .post<ApiResponse<{ message: string }>>(`${this.baseUrl}/reset-password`, {
        token,
        newPassword,
      })
      .pipe(map(({ data }) => data.message));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<string> {
    return this.http
      .post<ApiResponse<{ message: string }>>(
        `${this.baseUrl}/change-password`,
        { currentPassword, newPassword },
      )
      .pipe(
        map(({ data }) => data.message),
        tap(() => this.clearSession()),
      );
  }

  logout(): Observable<void> {
    return this.http
      .post<ApiResponse<{ message: string }>>(
        `${this.baseUrl}/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(() => undefined),
        finalize(() => this.clearSession()),
      );
  }

  restoreSession(): Observable<boolean> {
    return this.getFreshAccessToken().pipe(
      switchMap(() =>
        this.http.get<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/me`).pipe(
          tap(({ data }) => this.currentUser.set(data.user)),
          map(() => true),
        ),
      ),
      catchError((error: unknown) => {
        this.clearSession();
        if (error instanceof HttpErrorResponse && error.status === 401) {
          return of(false);
        }
        return throwError(() => error);
      }),
    );
  }

  getFreshAccessToken(): Observable<string> {
    if (this.refreshRequest) return this.refreshRequest;

    this.refreshRequest = this.http
      .post<ApiResponse<AccessTokenResponse>>(
        `${this.baseUrl}/refresh`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(({ data }) => {
          this.accessToken = data.accessToken;
          return data.accessToken;
        }),
        catchError((error: unknown) => {
          this.clearSession();
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshRequest = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshRequest;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  clearSession(): void {
    this.accessToken = null;
    this.currentUser.set(null);
  }
}

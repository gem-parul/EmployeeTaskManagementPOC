import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

const AUTH_RETRIED = new HttpContextToken<boolean>(() => false);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  if (!request.url.startsWith(environment.apiUrl)) return next(request);

  const excludedEndpoints = [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/logout',
    '/auth/forgot-password',
    '/auth/reset-password',
  ];
  if (excludedEndpoints.some((endpoint) => request.url.endsWith(endpoint))) {
    return next(request);
  }

  const token = auth.getAccessToken();
  const user = auth.currentUser();
  const activeRole = request.headers.get('X-Active-Role') ?? (user?.canSwitchRoles ? user.role : undefined);
  const roleHeaders: Record<string, string> = activeRole ? { 'X-Active-Role': activeRole } : {};
  const authorizedRequest = token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}`, ...roleHeaders } })
    : request;

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        !token ||
        request.context.get(AUTH_RETRIED)
      ) {
        return throwError(() => error);
      }

      return auth.getFreshAccessToken().pipe(
        switchMap((freshToken) =>
          next(
            request.clone({
              setHeaders: {
                Authorization: `Bearer ${freshToken}`,
                ...roleHeaders,
              },
              context: request.context.set(AUTH_RETRIED, true),
            }),
          ),
        ),
        catchError((refreshError: unknown) => throwError(() => refreshError)),
      );
    }),
  );
};

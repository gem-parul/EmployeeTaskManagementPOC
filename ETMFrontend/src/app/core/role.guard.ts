import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { UserRole } from './auth.models';

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const allowedRoles = route.data['roles'] as UserRole[] | undefined;
  const role = auth.currentUser()?.role;
  return !allowedRoles || (role !== undefined && allowedRoles.includes(role))
    ? true
    : router.createUrlTree(['/dashboard']);
};

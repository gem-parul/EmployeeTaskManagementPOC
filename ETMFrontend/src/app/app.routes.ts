import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { roleGuard } from './core/role.guard';
import { WorkspaceShell } from './layout/workspace-shell';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () => import('./auth/auth-page').then((module) => module.AuthPage),
    data: { mode: 'login' },
  },
  {
    path: 'register',
    loadComponent: () => import('./auth/auth-page').then((module) => module.AuthPage),
    data: { mode: 'register' },
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./auth/auth-page').then((module) => module.AuthPage),
    data: { mode: 'forgot' },
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./auth/auth-page').then((module) => module.AuthPage),
    data: { mode: 'reset' },
  },
  {
    path: '',
    component: WorkspaceShell,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./dashboard/overview-page').then((module) => module.OverviewPage),
      },
      {
        path: 'users',
        loadComponent: () => import('./features/users/users-page').then((module) => module.UsersPage),
        canActivate: [roleGuard],
        data: { roles: ['Admin'] },
      },
      {
        path: 'departments',
        loadComponent: () =>
          import('./features/departments/departments-page').then((module) => module.DepartmentsPage),
        canActivate: [roleGuard],
        data: { roles: ['Admin'] },
      },
      {
        path: 'departments/:id',
        loadComponent: () =>
          import('./features/departments/department-details-page').then((module) => module.DepartmentDetailsPage),
        canActivate: [roleGuard],
        data: { roles: ['Admin'] },
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./features/projects/projects-page').then((module) => module.ProjectsPage),
      },
      {
        path: 'tasks',
        loadComponent: () => import('./features/tasks/tasks-page').then((module) => module.TasksPage),
      },
      {
        path: 'reviews',
        loadComponent: () =>
          import('./features/reviews/reviews-page').then((module) => module.ReviewsPage),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/reports/reports-page').then((module) => module.ReportsPage),
        canActivate: [roleGuard],
        data: { roles: ['Admin', 'Manager'] },
      },
      {
        path: 'account',
        loadComponent: () =>
          import('./dashboard/dashboard-page').then((module) => module.AccountPage),
      },
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    ],
  },
  { path: '**', redirectTo: 'login' },
];

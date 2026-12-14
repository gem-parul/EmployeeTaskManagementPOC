import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { UserRole } from '../core/auth.models';

interface NavigationLink {
  label: string;
  path: string;
  roles: readonly string[];
}

const navigationLinks: NavigationLink[] = [
  { label: 'Overview', path: 'dashboard', roles: ['Admin', 'Manager', 'Employee'] },
  { label: 'Users', path: 'users', roles: ['Admin'] },
  { label: 'Departments', path: 'departments', roles: ['Admin'] },
  { label: 'Projects', path: 'projects', roles: ['Admin', 'Manager', 'Employee'] },
  { label: 'Tasks', path: 'tasks', roles: ['Admin', 'Manager', 'Employee'] },
  { label: 'Reviews', path: 'reviews', roles: ['Admin', 'Manager', 'Employee'] },
  { label: 'Reports', path: 'reports', roles: ['Admin', 'Manager'] },
];

@Component({
  selector: 'app-workspace-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './workspace-shell.html',
  styleUrl: './workspace-shell.scss',
})
export class WorkspaceShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly user = this.auth.currentUser;
  readonly navOpen = signal(false);
  readonly switchingRole = signal(false);
  readonly roleError = signal('');
  readonly logoutBusy = signal(false);
  readonly switchableRoles = computed<UserRole[]>(() => {
    const current = this.user();
    return current?.roles?.length ? current.roles : current?.role ? [current.role] : [];
  });
  readonly links = computed(() => {
    const role = this.user()?.role;
    return navigationLinks.filter((link) => role && link.roles.includes(role));
  });

  switchRole(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    const role = select.value;
    if (role !== 'Admin' && role !== 'Manager' && role !== 'Employee') return;
    this.switchingRole.set(true);
    this.roleError.set('');
    this.auth.switchRole(role).subscribe({
      next: () => {
        this.switchingRole.set(false);
        const goToDashboard = () => void this.router.navigateByUrl('/dashboard');
        if (this.router.url === '/dashboard') {
          void this.router
            .navigateByUrl('/account', { skipLocationChange: true })
            .then(goToDashboard);
        } else {
          goToDashboard();
        }
      },
      error: () => {
        select.value = this.user()?.role ?? '';
        this.roleError.set('Could not switch roles. Please try again.');
        this.switchingRole.set(false);
      },
    });
  }

  logout(): void {
    this.logoutBusy.set(true);
    this.auth.logout().subscribe({
      next: () => {
        this.logoutBusy.set(false);
        void this.router.navigateByUrl('/login');
      },
      error: () => {
        this.logoutBusy.set(false);
        void this.router.navigate(['/login'], { queryParams: { logoutFailed: '1' } });
      },
    });
  }
}

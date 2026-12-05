import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { AuthUser } from './auth.models';

describe('role switching', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const admin: AuthUser = {
    id: '1', fullName: 'Admin', email: 'admin@example.test',
    role: 'Admin', roles: ['Admin', 'Manager', 'Employee'], canSwitchRoles: true, departmentId: 'department',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    auth.login(admin.email, 'password').subscribe();
    http.expectOne('http://localhost:3000/api/v1/auth/login')
      .flush({ success: true, data: { user: admin, accessToken: 'token' } });
  });

  afterEach(() => http.verify());

  it('uses the selected role for authenticated requests, including after token refresh', () => {
    auth.switchRole('Employee').subscribe();
    const profile = http.expectOne('http://localhost:3000/api/v1/auth/me');
    expect(profile.request.headers.get('X-Active-Role')).toBe('Employee');
    profile.flush({ success: true, data: { user: { ...admin, role: 'Employee' } } });

    auth.switchRole('Manager').subscribe();
    const expired = http.expectOne('http://localhost:3000/api/v1/auth/me');
    expect(expired.request.headers.get('X-Active-Role')).toBe('Manager');
    expired.flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('http://localhost:3000/api/v1/auth/refresh')
      .flush({ success: true, data: { accessToken: 'new-token' } });
    const retry = http.expectOne('http://localhost:3000/api/v1/auth/me');
    expect(retry.request.headers.get('X-Active-Role')).toBe('Manager');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    retry.flush({ success: true, data: { user: { ...admin, role: 'Manager' } } });
    expect(auth.currentUser()?.role).toBe('Manager');
  });

  it('keeps the existing role if the server refuses a switch', () => {
    auth.switchRole('Manager').subscribe({ error: () => undefined });
    http.expectOne('http://localhost:3000/api/v1/auth/me')
      .flush({}, { status: 403, statusText: 'Forbidden' });
    expect(auth.currentUser()?.role).toBe('Admin');
  });
});

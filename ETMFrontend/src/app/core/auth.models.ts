export type UserRole = 'Admin' | 'Manager' | 'Employee';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  roles: UserRole[];
  canSwitchRoles: boolean;
  departmentId: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

export interface AccessTokenResponse {
  accessToken: string;
}

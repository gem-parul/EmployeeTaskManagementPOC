import { UserRole } from '../database/schemas';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  roles?: UserRole[];
  authVersion: number;
}

export interface AuthenticatedUser extends AccessTokenPayload {}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  roles: UserRole[];
  canSwitchRoles: boolean;
  departmentId: string | null;
}

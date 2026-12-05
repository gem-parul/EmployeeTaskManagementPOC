import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { AuthRepository } from '../database/auth.repository';
import { UserRole } from '../database/schemas';
import { AccessTokenGuard } from './access-token.guard';
import { AccessTokenPayload } from './auth.types';

describe('AccessTokenGuard', () => {
  const userId = new Types.ObjectId();
  const request: { headers: Record<string, string>; header: (name: string) => string | undefined; user?: AccessTokenPayload } = {
    headers: { authorization: 'Bearer access-token' },
    header: (name) => request.headers[name.toLowerCase()],
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as ExecutionContext;
  const jwtService = {
    verifyAsync: jest.fn(),
  };
  const repository = {
    findActiveUserById: jest.fn(),
  } as unknown as AuthRepository;
  const guard = new AccessTokenGuard(jwtService as never, repository);

  beforeEach(() => {
    request.user = undefined;
    delete request.headers['x-active-role'];
    jwtService.verifyAsync.mockResolvedValue({
      sub: userId.toString(),
      email: 'old@example.com',
      role: UserRole.ADMIN,
      authVersion: 0,
    });
    repository.findActiveUserById = jest.fn().mockResolvedValue({
      id: userId.toString(),
      email: 'current@example.com',
      role: UserRole.MANAGER,
      authVersion: 0,
    });
  });

  it('uses the current account role instead of stale JWT role claims', async () => {
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user?.role).toBe(UserRole.MANAGER);
    expect(request.user?.email).toBe('current@example.com');
  });

  it('rejects access tokens issued before the account password was changed', async () => {
    repository.findActiveUserById = jest.fn().mockResolvedValue({
      id: userId.toString(),
      email: 'current@example.com',
      role: UserRole.EMPLOYEE,
      authVersion: 1,
    });
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('allows an explicitly authorized admin to select a role', async () => {
    repository.findActiveUserById = jest.fn().mockResolvedValue({
      id: userId.toString(), email: 'admin@example.com', role: UserRole.ADMIN,
      roles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE],
      canSwitchRoles: true, authVersion: 0,
    });
    request.headers['x-active-role'] = UserRole.EMPLOYEE;
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user?.role).toBe(UserRole.EMPLOYEE);
  });

  it('rejects role escalation and invalid roles', async () => {
    request.headers['x-active-role'] = UserRole.ADMIN;
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    request.headers['x-active-role'] = 'Unknown';
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('does not allow a demoted account to use retained switching privileges', async () => {
    repository.findActiveUserById = jest.fn().mockResolvedValue({
      id: userId.toString(), email: 'manager@example.com', role: UserRole.MANAGER,
      canSwitchRoles: true, authVersion: 0,
    });
    request.headers['x-active-role'] = UserRole.ADMIN;
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });
});

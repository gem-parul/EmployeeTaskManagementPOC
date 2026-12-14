import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Request } from "express";
import { Types } from "mongoose";
import { AuthRepository } from "../database/auth.repository";
import { AccessTokenPayload } from "./auth.types";
import { UserRole } from "../database/schemas";

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly repository: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AccessTokenPayload }>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Authentication required");
    }

    let payload: AccessTokenPayload;
    try {
      const token = authorization.slice(7);
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
    if (!Types.ObjectId.isValid(payload.sub)) {
      throw new UnauthorizedException("Invalid or expired access token");
    }

    const user = await this.repository.findActiveUserById(
      new Types.ObjectId(payload.sub),
    );
    if (
      !user ||
      !Number.isInteger(payload.authVersion) ||
      payload.authVersion !== user.authVersion
    ) {
      throw new UnauthorizedException(
        "Access token is invalid or the account is inactive",
      );
    }
    const requestedRole = request.header("X-Active-Role");
    let activeRole = user.role;
    const assignedRoles = user.roles?.length ? user.roles : [user.role];
    if (requestedRole !== undefined) {
      if (!Object.values(UserRole).some((role) => role === requestedRole)) {
        throw new ForbiddenException("Invalid active role");
      }
      if (!assignedRoles.includes(requestedRole as UserRole)) {
        throw new ForbiddenException("Role switching is not permitted");
      }
      activeRole = requestedRole as UserRole;
    }
    request.user = {
      sub: user.id,
      email: user.email,
      role: activeRole,
      roles: assignedRoles,
      authVersion: user.authVersion,
    };
    return true;
  }
}

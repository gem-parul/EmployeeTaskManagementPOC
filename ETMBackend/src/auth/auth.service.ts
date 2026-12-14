import {
  Injectable,
  Logger,
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { compare, hash } from "bcryptjs";
import nodemailer, { Transporter } from "nodemailer";
import { ChangePasswordDto, RegisterDto, ResetPasswordDto } from "./auth.dto";
import { AccessTokenPayload, PublicUser } from "./auth.types";
import { RecordStatus, UserDocument, UserRole } from "../database/schemas";
import { AuthRepository } from "../database/auth.repository";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(input: RegisterDto): Promise<{ user: PublicUser }> {
    this.assertBcryptPasswordSize(input.password);
    const email = input.email.trim().toLowerCase();
    const user = await this.repository.createUser({
      fullName: input.fullName.trim(),
      email,
      passwordHash: await hash(input.password, 12),
      role: UserRole.EMPLOYEE,
      roles: [UserRole.EMPLOYEE],
      status: RecordStatus.ACTIVE,
    });
    this.logger.log(
      JSON.stringify({ event: "auth.registration.succeeded", userId: user.id }),
    );
    return { user: this.toPublicUser(user) };
  }

  async login(
    emailInput: string,
    password: string,
  ): Promise<{ user: PublicUser } & AuthTokens> {
    if (Buffer.byteLength(password, "utf8") > 72) {
      throw new UnauthorizedException("Invalid email or password");
    }
    const email = emailInput.trim().toLowerCase();
    const user = await this.repository.findActiveUserByEmail(email, true);
    const passwordMatches = user
      ? await compare(password, user.passwordHash)
      : false;
    if (!user || !passwordMatches) {
      this.logger.warn(JSON.stringify({ event: "auth.login.failed" }));
      throw new UnauthorizedException("Invalid email or password");
    }

    const tokens = await this.issueTokens(user);
    this.logger.log(
      JSON.stringify({ event: "auth.login.succeeded", userId: user.id }),
    );
    return { user: this.toPublicUser(user), ...tokens };
  }

  async refresh(rawToken: string | undefined): Promise<AuthTokens> {
    if (!rawToken)
      throw new UnauthorizedException("Refresh session is missing");
    const tokenHash = this.hashToken(rawToken);
    const session = await this.repository.consumeSession(tokenHash, new Date());
    if (!session)
      throw new UnauthorizedException("Refresh session is invalid or expired");

    const user = await this.repository.findActiveUserById(session.userId);
    if (!user) throw new UnauthorizedException("User is not active");
    return this.issueTokens(user);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (rawToken) {
      await this.repository.revokeSession(this.hashToken(rawToken));
    }
  }

  async getProfile(userId: string, activeRole: UserRole): Promise<PublicUser> {
    const user = await this.repository.findActiveUserById(
      new Types.ObjectId(userId),
    );
    if (!user)
      throw new UnauthorizedException("Account is inactive or does not exist");
    return { ...this.toPublicUser(user), role: activeRole };
  }

  async changePassword(
    userId: string,
    input: ChangePasswordDto,
  ): Promise<{ message: string }> {
    if (Buffer.byteLength(input.currentPassword, "utf8") > 72) {
      throw new UnauthorizedException("Current password is incorrect");
    }
    const user = await this.repository.findActiveUserById(
      new Types.ObjectId(userId),
      true,
    );
    if (!user || !(await compare(input.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException("Current password is incorrect");
    }
    this.assertBcryptPasswordSize(input.newPassword);
    await this.repository.changePassword(
      user,
      await hash(input.newPassword, 12),
    );
    await Promise.all([
      this.repository.revokeUserSessions(new Types.ObjectId(userId)),
      this.repository.deleteResetTokens(new Types.ObjectId(userId)),
    ]);
    this.logger.log(
      JSON.stringify({ event: "auth.password.changed", userId: user.id }),
    );
    return { message: "Password updated. Please sign in again." };
  }

  async requestPasswordReset(
    emailInput: string,
    newPassword?: string,
  ): Promise<{ message: string }> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.repository.findActiveUserByEmail(email);

    if (newPassword) {
      if (
        this.config.get<string>("ALLOW_INSECURE_PASSWORD_RESET", "false") !==
          "true" ||
        this.config.get<string>("NODE_ENV", "development") === "production"
      ) {
        throw new ServiceUnavailableException(
          "Direct password reset is disabled",
        );
      }
      this.assertBcryptPasswordSize(newPassword);
      if (user) {
        await this.repository.changePassword(user, await hash(newPassword, 12));
        await Promise.all([
          this.repository.revokeUserSessions(user._id),
          this.repository.deleteResetTokens(user._id),
        ]);
        this.logger.log(
          JSON.stringify({
            event: "auth.password-reset.direct-succeeded",
            userId: user.id,
          }),
        );
      }
      return {
        message:
          "If an active account matches that email, the password has been updated.",
      };
    }

    const mailer = this.createMailer();
    if (user) {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = this.hashToken(rawToken);
      await this.repository.deleteResetTokens(user._id);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await this.repository.createPasswordReset(user._id, tokenHash, expiresAt);
      const resetUrl = new URL(
        this.config.getOrThrow<string>("PASSWORD_RESET_URL"),
      );
      resetUrl.searchParams.set("token", rawToken);
      try {
        await mailer.sendMail({
          from: this.config.getOrThrow<string>("SMTP_FROM"),
          to: user.email,
          subject: "Reset your ETM password",
          text: `Use this link within 15 minutes to reset your password: ${resetUrl.toString()}`,
        });
      } catch (error) {
        await this.repository.deletePasswordReset(tokenHash);
        this.logger.error(
          JSON.stringify({
            event: "auth.password-reset.email-failed",
            userId: user.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          }),
        );
        throw new ServiceUnavailableException(
          "Password reset email could not be sent",
        );
      }
    }
    return {
      message:
        "If an active account matches that email, reset instructions will be sent.",
    };
  }

  async resetPassword(input: ResetPasswordDto): Promise<{ message: string }> {
    this.assertBcryptPasswordSize(input.newPassword);
    const tokenHash = this.hashToken(input.token);
    const reset = await this.repository.consumePasswordReset(
      tokenHash,
      new Date(),
    );
    if (!reset)
      throw new UnauthorizedException(
        "Password reset link is invalid or expired",
      );

    const user = await this.repository.findActiveUserById(reset.userId);
    if (!user)
      throw new UnauthorizedException(
        "Password reset link is invalid or expired",
      );
    await this.repository.changePassword(
      user,
      await hash(input.newPassword, 12),
    );
    await Promise.all([
      this.repository.revokeUserSessions(user._id),
      this.repository.deleteResetTokens(user._id),
    ]);
    this.logger.log(
      JSON.stringify({
        event: "auth.password-reset.succeeded",
        userId: user.id,
      }),
    );
    return { message: "Password updated. Please sign in again." };
  }

  private async issueTokens(user: UserDocument): Promise<AuthTokens> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      roles: user.roles?.length ? user.roles : [user.role],
      authVersion: user.authVersion,
    };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = randomBytes(48).toString("base64url");
    const refreshDays = this.config.get<number>("JWT_REFRESH_TTL_DAYS", 7);
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    await this.repository.createSession(
      user._id,
      this.hashToken(refreshToken),
      expiresAt,
    );
    return { accessToken, refreshToken };
  }

  private createMailer(): Transporter {
    const host = this.config.get<string>("SMTP_HOST");
    const from = this.config.get<string>("SMTP_FROM");
    if (!host || !from) {
      throw new ServiceUnavailableException(
        "Password reset email is not configured",
      );
    }
    const port = Number(this.config.get<string>("SMTP_PORT", "587"));
    return nodemailer.createTransport({
      host,
      port,
      secure: this.config.get<string>("SMTP_SECURE", "false") === "true",
      requireTLS: this.config.get<string>("SMTP_SECURE", "false") !== "true",
      disableFileAccess: true,
      disableUrlAccess: true,
      auth: this.config.get<string>("SMTP_USER")
        ? {
            user: this.config.getOrThrow<string>("SMTP_USER"),
            pass: this.config.getOrThrow<string>("SMTP_PASSWORD"),
          }
        : undefined,
    });
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private assertBcryptPasswordSize(password: string): void {
    if (Buffer.byteLength(password, "utf8") > 72) {
      throw new BadRequestException(
        "Password must be no more than 72 UTF-8 bytes",
      );
    }
  }

  private toPublicUser(user: UserDocument): PublicUser {
    const roles = user.roles?.length ? user.roles : [user.role];
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      canSwitchRoles:
        roles.length > 1 ||
        (user.role === UserRole.ADMIN && user.canSwitchRoles === true),
      roles,
      departmentId: user.departmentId?.toString() ?? null,
    };
  }
}

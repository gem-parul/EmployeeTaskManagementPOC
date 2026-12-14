import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";
import { CookieOptions, Request, Response } from "express";
import { AccessTokenGuard } from "./access-token.guard";
import { AuthService } from "./auth.service";
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from "./auth.dto";
import { CurrentUser } from "./current-user.decorator";
import { AuthenticatedUser } from "./auth.types";

const REFRESH_COOKIE = "etm_refresh";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() input: RegisterDto) {
    return { success: true, data: await this.auth.register(input) };
  }

  @Get("me")
  @UseGuards(AccessTokenGuard)
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      data: { user: await this.auth.getProfile(user.sub, user.role) },
    };
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body() input: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const result = await this.auth.login(input.email, input.password);
    this.setRefreshCookie(response, result.refreshToken);
    return {
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    };
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const result = await this.auth.refresh(this.getRefreshCookie(request));
    this.setRefreshCookie(response, result.refreshToken);
    return { success: true, data: { accessToken: result.accessToken } };
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    await this.auth.logout(this.getRefreshCookie(request));
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    return { success: true, data: { message: "Signed out" } };
  }

  @Post("change-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccessTokenGuard)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ChangePasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.changePassword(user.sub, input);
    await this.auth.logout(this.getRefreshCookie(request));
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    return { success: true, data: result };
  }

  @Post("forgot-password")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async forgotPassword(@Body() input: ForgotPasswordDto) {
    return {
      success: true,
      data: await this.auth.requestPasswordReset(
        input.email,
        input.newPassword,
      ),
    };
  }

  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async resetPassword(@Body() input: ResetPasswordDto) {
    return { success: true, data: await this.auth.resetPassword(input) };
  }

  private setRefreshCookie(response: Response, refreshToken: string): void {
    response.cookie(REFRESH_COOKIE, refreshToken, {
      ...this.cookieOptions(),
      maxAge:
        this.config.get<number>("JWT_REFRESH_TTL_DAYS", 7) *
        24 *
        60 *
        60 *
        1000,
    });
  }

  private cookieOptions(): CookieOptions {
    const domain = this.config.get<string>("COOKIE_DOMAIN");
    return {
      httpOnly: true,
      secure: this.config.get<string>("COOKIE_SECURE", "false") === "true",
      sameSite: this.config.get<"strict" | "lax" | "none">(
        "COOKIE_SAME_SITE",
        "strict",
      ),
      path: "/api/v1/auth",
      ...(domain ? { domain } : {}),
    };
  }

  private assertTrustedOrigin(request: Request): void {
    const origin = request.headers.origin;
    if (
      origin &&
      origin !== this.config.getOrThrow<string>("FRONTEND_ORIGIN")
    ) {
      throw new ForbiddenException("Request origin is not allowed");
    }
  }

  private getRefreshCookie(request: Request): string | undefined {
    const cookie = request.cookies?.[REFRESH_COOKIE];
    return typeof cookie === "string" ? cookie : undefined;
  }
}

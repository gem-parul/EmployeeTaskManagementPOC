import { plainToInstance } from "class-transformer";
import { Type } from "class-transformer";
import {
  IsBooleanString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  IsUrl,
  validateSync,
} from "class-validator";

class EnvironmentVariables {
  @IsIn(["development", "test", "production"])
  NODE_ENV = "development";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\//)
  MONGODB_URI!: string;

  @IsString()
  @Matches(/^.{32,}$/)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @Matches(/^[1-9]\d{0,3}[smhd]$/)
  JWT_ACCESS_TTL = "15m";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  JWT_REFRESH_TTL_DAYS = 7;

  @IsString()
  @IsUrl({ require_tld: false, protocols: ["http", "https"] })
  FRONTEND_ORIGIN!: string;

  @IsOptional()
  @IsBooleanString()
  COOKIE_SECURE = "false";

  @IsOptional()
  @IsIn(["strict", "lax", "none"])
  COOKIE_SAME_SITE = "strict";

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT = 587;

  @IsOptional()
  @IsBooleanString()
  SMTP_SECURE = "false";

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsOptional()
  @IsEmail()
  SMTP_FROM?: string;

  @IsOptional()
  @IsUrl({ require_tld: false, protocols: ["http", "https"] })
  PASSWORD_RESET_URL?: string;

  @IsOptional()
  @IsBooleanString()
  ALLOW_INSECURE_PASSWORD_RESET = "false";

  @IsOptional()
  @IsEmail()
  SEED_ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  SEED_ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsEmail()
  SEED_MANAGER_EMAIL?: string;

  @IsOptional()
  @IsString()
  SEED_MANAGER_PASSWORD?: string;
}

export function validateEnvironment(
  values: Record<string, unknown>,
): EnvironmentVariables {
  const normalized = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== ""),
  );
  const validated = plainToInstance(EnvironmentVariables, normalized, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration: ${errors
        .flatMap((error) => Object.values(error.constraints ?? {}))
        .join("; ")}`,
    );
  }
  if (
    validated.NODE_ENV === "production" &&
    validated.COOKIE_SECURE !== "true"
  ) {
    throw new Error("COOKIE_SECURE must be true in production");
  }
  if (
    validated.NODE_ENV === "production" &&
    new URL(validated.FRONTEND_ORIGIN).protocol !== "https:"
  ) {
    throw new Error("FRONTEND_ORIGIN must use HTTPS in production");
  }
  if (new URL(validated.FRONTEND_ORIGIN).origin !== validated.FRONTEND_ORIGIN) {
    throw new Error(
      "FRONTEND_ORIGIN must be an origin without a path or trailing slash",
    );
  }
  if (
    validated.SMTP_HOST &&
    (!validated.SMTP_FROM || !validated.PASSWORD_RESET_URL)
  ) {
    throw new Error(
      "SMTP_FROM and PASSWORD_RESET_URL are required when SMTP_HOST is configured",
    );
  }
  if (validated.SMTP_USER && !validated.SMTP_PASSWORD) {
    throw new Error("SMTP_PASSWORD is required when SMTP_USER is configured");
  }
  if (
    validated.NODE_ENV === "production" &&
    (!validated.SMTP_HOST ||
      !validated.SMTP_FROM ||
      !validated.PASSWORD_RESET_URL)
  ) {
    throw new Error(
      "SMTP_HOST, SMTP_FROM, and PASSWORD_RESET_URL are required in production",
    );
  }
  if (
    validated.NODE_ENV === "production" &&
    validated.ALLOW_INSECURE_PASSWORD_RESET === "true"
  ) {
    throw new Error(
      "ALLOW_INSECURE_PASSWORD_RESET must be false in production",
    );
  }
  if (
    validated.NODE_ENV === "production" &&
    validated.PASSWORD_RESET_URL &&
    new URL(validated.PASSWORD_RESET_URL).protocol !== "https:"
  ) {
    throw new Error("PASSWORD_RESET_URL must use HTTPS in production");
  }
  return validated;
}

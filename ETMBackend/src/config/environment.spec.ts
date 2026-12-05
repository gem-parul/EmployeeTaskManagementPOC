import 'reflect-metadata';
import { validateEnvironment } from './environment';

const validDevelopmentEnvironment = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb+srv://user:password@cluster.example.test/etm',
  JWT_ACCESS_SECRET: 'a'.repeat(48),
  FRONTEND_ORIGIN: 'http://localhost:4200',
};

describe('environment configuration', () => {
  it('accepts local configuration without optional SMTP settings', () => {
    const config = validateEnvironment(validDevelopmentEnvironment);
    expect(config.COOKIE_SECURE).toBe('false');
    expect(config.JWT_REFRESH_TTL_DAYS).toBe(7);
  });

  it('requires secure cookies and reset-email configuration in production', () => {
    expect(() =>
      validateEnvironment({
        ...validDevelopmentEnvironment,
        NODE_ENV: 'production',
      }),
    ).toThrow('COOKIE_SECURE must be true in production');
    expect(() =>
      validateEnvironment({
        ...validDevelopmentEnvironment,
        NODE_ENV: 'production',
        FRONTEND_ORIGIN: 'https://app.example.test',
        COOKIE_SECURE: 'true',
      }),
    ).toThrow('SMTP_HOST, SMTP_FROM, and PASSWORD_RESET_URL are required in production');
  });

  it('accepts a complete secure production configuration', () => {
    expect(() =>
      validateEnvironment({
        ...validDevelopmentEnvironment,
        NODE_ENV: 'production',
        FRONTEND_ORIGIN: 'https://app.example.test',
        COOKIE_SECURE: 'true',
        SMTP_HOST: 'smtp.example.test',
        SMTP_FROM: 'no-reply@example.test',
        PASSWORD_RESET_URL: 'https://app.example.test/reset-password',
      }),
    ).not.toThrow();
  });

  it('rejects frontend URLs that are not valid origins', () => {
    expect(() =>
      validateEnvironment({
        ...validDevelopmentEnvironment,
        FRONTEND_ORIGIN: 'http://localhost:4200/app',
      }),
    ).toThrow('FRONTEND_ORIGIN must be an origin without a path or trailing slash');
  });
});

import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { RegisterDto } from './auth.dto';

describe('registration input validation', () => {
  const validationPipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const metadata = { type: 'body' as const, metatype: RegisterDto };

  it('rejects attempts to set a privileged role during public registration', async () => {
    await expect(
      validationPipe.transform(
        {
          fullName: 'Example Employee',
          email: 'employee@example.com',
          password: 'StrongPassword9!',
          role: 'Admin',
        },
        metadata,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects passwords that do not meet the minimum complexity policy', async () => {
    await expect(
      validationPipe.transform(
        {
          fullName: 'Example Employee',
          email: 'employee@example.com',
          password: 'simplepassword',
        },
        metadata,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

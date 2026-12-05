import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { UserRole } from '../database/schemas';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService task export', () => {
  const task = {
    _id: new Types.ObjectId(),
    title: '=HYPERLINK("https://example.invalid","open")',
    status: 'To Do',
    priority: 'High',
    dueDate: new Date('2026-12-01T00:00:00.000Z'),
    projectId: new Types.ObjectId(),
    assigneeId: new Types.ObjectId(),
  };
  const repository = {
    tasksForExport: jest.fn().mockResolvedValue([task]),
  };
  const service = new AnalyticsService(repository as unknown as AnalyticsRepository);
  const admin = {
    sub: new Types.ObjectId().toString(),
    email: 'admin@example.com',
    role: UserRole.ADMIN,
    authVersion: 0,
  };

  it('neutralizes spreadsheet formulas in exported task fields', async () => {
    const csv = await service.exportTasks(admin, {});
    const titleField = csv.split('\r\n')[1].split(',')[1];
    expect(titleField.startsWith('"\'=')).toBe(true);
  });

  it('rejects invalid date ranges before querying task data', async () => {
    await expect(
      service.exportTasks(admin, {
        from: '2026-12-02T00:00:00.000Z',
        to: '2026-12-01T00:00:00.000Z',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.tasksForExport).not.toHaveBeenCalled();
  });
});

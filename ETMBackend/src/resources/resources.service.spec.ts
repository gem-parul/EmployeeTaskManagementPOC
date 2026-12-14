import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskStatus, UserRole } from '../database/schemas';
import { AuthRepository } from '../database/auth.repository';
import {
  DepartmentRepository,
  NotificationRepository,
  ProjectRepository,
  ReviewRepository,
  TaskCommentRepository,
  TaskRepository,
  UserRepository,
} from './resources.repository';
import { ResourcesService } from './resources.service';

describe('ResourcesService authorization', () => {
  it('rejects a project whose target date is not after its start date', async () => {
    const departments = {
      findOne: jest.fn().mockResolvedValue({
        id: new Types.ObjectId().toString(),
        _id: new Types.ObjectId(),
        status: 'Active',
      }),
    };
    const service = new ResourcesService(
      {} as UserRepository,
      departments as unknown as DepartmentRepository,
      {} as ProjectRepository,
      {} as TaskRepository,
      {} as TaskCommentRepository,
      {} as ReviewRepository,
      {} as NotificationRepository,
      {} as AuthRepository,
    );
    const actor = {
      sub: new Types.ObjectId().toString(),
      email: 'admin@example.com',
      role: UserRole.ADMIN,
      authVersion: 0,
      roles: [UserRole.ADMIN],
    };

    await expect(
      service.createProject({
        name: 'Invalid Timeline',
        departmentId: new Types.ObjectId().toString(),
        startDate: '2026-12-31T00:00:00.000Z',
        targetDate: '2026-12-15T00:00:00.000Z',
      }, actor),
    ).rejects.toThrow(BadRequestException);
  });

  it('does not allow an employee to change another employee task status', async () => {
    const tasks = {
      findOne: jest.fn().mockResolvedValue({
        assigneeId: new Types.ObjectId(),
        assignedById: new Types.ObjectId(),
      }),
      updateById: jest.fn(),
    };
    const service = new ResourcesService(
      {} as UserRepository,
      {} as DepartmentRepository,
      {} as ProjectRepository,
      tasks as unknown as TaskRepository,
      {} as TaskCommentRepository,
      {} as ReviewRepository,
      {} as NotificationRepository,
      {} as AuthRepository,
    );
    const actor = {
      sub: new Types.ObjectId().toString(),
      email: 'employee@example.com',
      role: UserRole.EMPLOYEE,
      authVersion: 0,
    };

    await expect(
      service.updateTaskStatus(
        new Types.ObjectId().toString(),
        TaskStatus.COMPLETED,
        actor,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(tasks.updateById).not.toHaveBeenCalled();
  });
});

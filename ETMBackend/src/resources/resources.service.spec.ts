import { ForbiddenException } from '@nestjs/common';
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

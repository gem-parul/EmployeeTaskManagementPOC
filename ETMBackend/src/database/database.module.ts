import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthRepository } from './auth.repository';
import {
  AuthSession,
  AuthSessionSchema,
  Department,
  DepartmentSchema,
  Notification,
  NotificationSchema,
  PasswordReset,
  PasswordResetSchema,
  Project,
  ProjectSchema,
  Review,
  ReviewSchema,
  Task,
  TaskComment,
  TaskCommentSchema,
  TaskSchema,
  User,
  UserSchema,
} from './schemas';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Department.name, schema: DepartmentSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: Task.name, schema: TaskSchema },
      { name: TaskComment.name, schema: TaskCommentSchema },
      { name: Review.name, schema: ReviewSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: AuthSession.name, schema: AuthSessionSchema },
      { name: PasswordReset.name, schema: PasswordResetSchema },
    ]),
  ],
  providers: [AuthRepository],
  exports: [MongooseModule, AuthRepository],
})
export class DatabaseModule {}

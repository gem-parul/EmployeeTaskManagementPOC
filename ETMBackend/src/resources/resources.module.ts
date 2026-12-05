import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { MongoIdPipe } from '../common/mongo-id.pipe';
import { ResourcesController } from './resources.controller';
import { ResourcesService } from './resources.service';
import {
  DepartmentRepository,
  NotificationRepository,
  ProjectRepository,
  ReviewRepository,
  TaskCommentRepository,
  TaskRepository,
  UserRepository,
} from './resources.repository';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ResourcesController],
  providers: [
    ResourcesService,
    MongoIdPipe,
    UserRepository,
    DepartmentRepository,
    ProjectRepository,
    TaskRepository,
    TaskCommentRepository,
    ReviewRepository,
    NotificationRepository,
  ],
})
export class ResourcesModule {}

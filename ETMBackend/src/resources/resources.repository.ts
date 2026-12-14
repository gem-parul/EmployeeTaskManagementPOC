import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  FilterQuery,
  HydratedDocument,
  Model,
  UpdateQuery,
} from 'mongoose';
import {
  Department,
  Notification,
  Project,
  Review,
  Task,
  TaskComment,
  User,
} from '../database/schemas';

export interface PageResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export class MongooseRepository<T> {
  constructor(protected readonly model: Model<T>) {}

  async list(
    filter: FilterQuery<T>,
    page: number,
    limit: number,
    sortBy = 'createdAt',
    sortOrder: 'asc' | 'desc' = 'desc',
    selection?: string,
  ): Promise<PageResult<HydratedDocument<T>>> {
    const query = this.model
      .find(filter)
      .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    if (selection) query.select(selection);
    const [items, total] = await Promise.all([query.exec(), this.model.countDocuments(filter).exec()]);
    return { items, page, limit, total };
  }

  findOne(filter: FilterQuery<T>) {
    return this.model.findOne(filter).exec();
  }

  findById(id: string) {
    return this.model.findById(id).exec();
  }

  create(input: Partial<T>) {
    return this.model.create(input);
  }

  updateById(id: string, update: UpdateQuery<T>) {
    return this.model
      .findByIdAndUpdate(id, update, { new: true, runValidators: true })
      .exec();
  }

  updateMany(filter: FilterQuery<T>, update: UpdateQuery<T>) {
    return this.model.updateMany(filter, update).exec();
  }
}

@Injectable()
export class UserRepository extends MongooseRepository<User> {
  constructor(@InjectModel(User.name) model: Model<User>) {
    super(model);
  }
}

@Injectable()
export class DepartmentRepository extends MongooseRepository<Department> {
  constructor(@InjectModel(Department.name) model: Model<Department>) {
    super(model);
  }
}

@Injectable()
export class ProjectRepository extends MongooseRepository<Project> {
  constructor(@InjectModel(Project.name) model: Model<Project>) {
    super(model);
  }
}

@Injectable()
export class TaskRepository extends MongooseRepository<Task> {
  constructor(@InjectModel(Task.name) model: Model<Task>) {
    super(model);
  }
}

@Injectable()
export class TaskCommentRepository extends MongooseRepository<TaskComment> {
  constructor(@InjectModel(TaskComment.name) model: Model<TaskComment>) {
    super(model);
  }
}

@Injectable()
export class ReviewRepository extends MongooseRepository<Review> {
  constructor(@InjectModel(Review.name) model: Model<Review>) {
    super(model);
  }
}

@Injectable()
export class NotificationRepository extends MongooseRepository<Notification> {
  constructor(@InjectModel(Notification.name) model: Model<Notification>) {
    super(model);
  }
}

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { FilterQuery, Types } from 'mongoose';
import { AuthenticatedUser } from '../auth/auth.types';
import {
  Department,
  DepartmentDocument,
  Notification,
  Project,
  ProjectStatus,
  RecordStatus,
  Review,
  ReviewStatus,
  Task,
  TaskComment,
  TaskStatus,
  User,
  UserDocument,
  UserRole,
} from '../database/schemas';
import { AuthRepository } from '../database/auth.repository';
import {
  CreateDepartmentDto,
  CreateProjectDto,
  CreateReviewDto,
  CreateTaskCommentDto,
  CreateTaskDto,
  CreateUserDto,
  PaginationDto,
  UpdateDepartmentDto,
  UpdateProjectDto,
  UpdateReviewDto,
  UpdateTaskDto,
  UpdateUserDto,
} from './resources.dto';
import {
  DepartmentRepository,
  NotificationRepository,
  PageResult,
  ProjectRepository,
  ReviewRepository,
  TaskCommentRepository,
  TaskRepository,
  UserRepository,
} from './resources.repository';

@Injectable()
export class ResourcesService {
  private readonly logger = new Logger(ResourcesService.name);

  constructor(
    private readonly users: UserRepository,
    private readonly departments: DepartmentRepository,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly comments: TaskCommentRepository,
    private readonly reviews: ReviewRepository,
    private readonly notifications: NotificationRepository,
    private readonly authRepository: AuthRepository,
  ) {}

  async listUsers(query: PaginationDto): Promise<PageResult<UserDocument>> {
    const filter: FilterQuery<User> = { deletedAt: null };
    const conditions: FilterQuery<User>[] = [{ deletedAt: null }];
    if (query.role) {
      conditions.push({
        $or: [
        { role: query.role },
        { roles: { $in: [query.role] } },
        ],
      });
    }
    const search = this.searchPattern(query.search);
    if (search) conditions.push({ $or: [{ fullName: search }, { email: search }] });
    const status = this.matchStatus(query.status, Object.values(RecordStatus));
    if (status) filter.status = status;
    if (conditions.length > 1) filter.$and = conditions;
    return this.users.list(
      filter,
      query.page,
      query.limit,
      query.sortBy,
      query.sortOrder,
      '_id fullName email role roles departmentId status createdAt updatedAt',
    );
  }

  async createUser(input: CreateUserDto, actor: AuthenticatedUser) {
    if (Buffer.byteLength(input.password, 'utf8') > 72) {
      throw new BadRequestException('Password must be no more than 72 UTF-8 bytes');
    }
    if (
      input.roles.includes(UserRole.MANAGER) &&
      !input.roles.includes(UserRole.EMPLOYEE) &&
      input.departmentId
    ) {
      throw new BadRequestException('Assign a Manager through the department manager field');
    }
    await this.assertDepartment(input.departmentId);
    const user = await this.users.create({
      fullName: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: await hash(input.password, 12),
      role: input.roles[0],
      roles: input.roles,
      departmentId: input.departmentId ? new Types.ObjectId(input.departmentId) : null,
      status: RecordStatus.ACTIVE,
      createdBy: new Types.ObjectId(actor.sub),
      updatedBy: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
    this.logger.log(
      JSON.stringify({ event: 'user.created', actorId: actor.sub, targetId: user.id }),
    );
    return this.publicUser(user);
  }

  async updateUser(id: string, input: UpdateUserDto, actor: AuthenticatedUser) {
    const current = await this.findUser(id);
    if (
      current.id === actor.sub &&
      (input.status === RecordStatus.INACTIVE ||
        (input.roles !== undefined && !input.roles.includes(UserRole.ADMIN)))
    ) {
      throw new BadRequestException('You cannot disable or demote your own administrator account');
    }
    if (
      input.roles?.includes(UserRole.MANAGER) &&
      !input.roles.includes(UserRole.EMPLOYEE) &&
      input.departmentId
    ) {
      throw new BadRequestException('Assign a Manager through the department manager field');
    }
    if (
      input.roles !== undefined &&
      current.role === UserRole.MANAGER &&
      !input.roles.includes(UserRole.MANAGER)
    ) {
      const managedDepartment = await this.departments.findOne({
        managerIds: current._id,
        deletedAt: null,
      });
      if (managedDepartment) {
        throw new BadRequestException('Assign another department manager before changing this role');
      }
    }
    if (
      current.role === UserRole.MANAGER &&
      input.departmentId !== undefined &&
      (!input.roles || !input.roles.includes(UserRole.EMPLOYEE))
    ) {
      throw new BadRequestException('Change a Manager department through the department manager field');
    }
    if (input.departmentId) await this.assertDepartment(input.departmentId);
    if (input.roles !== undefined && !input.roles.includes(UserRole.EMPLOYEE)) {
      if (input.departmentId === undefined) input.departmentId = null;
    }
    const update: Partial<User> = {
      ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
      ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
      ...(input.roles !== undefined
        ? { role: input.roles[0], roles: input.roles }
        : {}),
      ...(input.departmentId !== undefined
        ? { departmentId: input.departmentId ? new Types.ObjectId(input.departmentId) : null }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedBy: new Types.ObjectId(actor.sub),
    };
    const updated = await this.users.updateById(current.id, { $set: update });
    if (!updated) throw new NotFoundException('User not found');
    if (current.role === UserRole.MANAGER && input.status === RecordStatus.INACTIVE) {
      await this.clearDepartmentManager(current._id, actor.sub);
    }
    if (input.status === RecordStatus.INACTIVE || input.roles !== undefined) {
      await this.authRepository.revokeUserSessions(updated._id);
    }
    this.logger.log(
      JSON.stringify({ event: 'user.updated', actorId: actor.sub, targetId: updated.id }),
    );
    return this.publicUser(updated);
  }

  async deleteUser(id: string, actor: AuthenticatedUser): Promise<{ message: string }> {
    const user = await this.findUser(id);
    if (user.id === actor.sub) throw new BadRequestException('You cannot deactivate your own account');
    if (user.role === UserRole.MANAGER) await this.clearDepartmentManager(user._id, actor.sub);
    await this.users.updateById(id, {
      $set: {
        deletedAt: new Date(),
        status: RecordStatus.INACTIVE,
        updatedBy: new Types.ObjectId(actor.sub),
      },
    });
    await this.authRepository.revokeUserSessions(user._id);
    this.logger.log(
      JSON.stringify({ event: 'user.deactivated', actorId: actor.sub, targetId: user.id }),
    );
    return { message: 'User deactivated' };
  }

  async listDepartments(actor: AuthenticatedUser, query: PaginationDto) {
    const filter: FilterQuery<Department> = { deletedAt: null };
    if (actor.role !== UserRole.ADMIN) filter.status = RecordStatus.ACTIVE;
    const search = this.searchPattern(query.search);
    if (search) filter.$or = [{ name: search }, { code: search }];
    const status = this.matchStatus(query.status, Object.values(RecordStatus));
    if (actor.role === UserRole.ADMIN && status) filter.status = status;
    return this.departments.list(filter, query.page, query.limit, query.sortBy, query.sortOrder);
  }

  async getDepartment(id: string): Promise<DepartmentDocument> {
    return this.findDepartment(id);
  }

  async createDepartment(input: CreateDepartmentDto, actor: AuthenticatedUser) {
    const name = input.name.trim();
    const code = input.code.trim().toUpperCase();
    const activeDuplicate = await this.departments.findOne({
      deletedAt: null,
      $or: [
        { name: new RegExp(`^${this.escapeRegex(name)}$`, 'i') },
        { code },
      ],
    });
    if (activeDuplicate) {
      const duplicateName = activeDuplicate.name.toLowerCase() === name.toLowerCase();
      throw new BadRequestException(
        duplicateName
          ? 'A client council with this name already exists'
          : 'A client council with this code already exists',
      );
    }
    const archivedDuplicate = await this.departments.findOne({
      deletedAt: { $ne: null },
      $or: [
        { name: new RegExp(`^${this.escapeRegex(name)}$`, 'i') },
        { code },
      ],
    });
    if (archivedDuplicate) {
      const managerIds = input.managerIds ?? (input.managerId ? [input.managerId] : []);
      const managers = await Promise.all(managerIds.map((id) => this.findManager(id)));
      const reactivated = await this.departments.updateById(archivedDuplicate.id, {
        $set: {
          name,
          code,
          description: input.description?.trim(),
          managerIds: managers.map((manager) => manager._id),
          status: RecordStatus.ACTIVE,
          deletedAt: null,
          updatedBy: new Types.ObjectId(actor.sub),
        },
      });
      if (!reactivated) throw new NotFoundException('Archived client council could not be restored');
      for (const manager of managers) {
        await this.users.updateById(manager.id, {
          $set: {
            departmentId: reactivated._id,
            roles: [...new Set([...(manager.roles ?? [manager.role]), UserRole.MANAGER])],
            updatedBy: new Types.ObjectId(actor.sub),
          },
        });
      }
      this.logger.log(
        JSON.stringify({ event: 'department.reactivated', actorId: actor.sub, targetId: reactivated.id }),
      );
      return reactivated;
    }
    const managerIds = input.managerIds ?? (input.managerId ? [input.managerId] : []);
    const managers = await Promise.all(managerIds.map((id) => this.findManager(id)));
    const department = await this.departments.create({
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      description: input.description?.trim(),
      managerIds: managers.map((manager) => manager._id),
      status: RecordStatus.ACTIVE,
      createdBy: new Types.ObjectId(actor.sub),
      updatedBy: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
    for (const manager of managers) {
      await this.users.updateById(manager.id, {
        $set: {
          departmentId: department._id,
          roles: [...new Set([...(manager.roles ?? [manager.role]), UserRole.MANAGER])],
          updatedBy: new Types.ObjectId(actor.sub),
        },
      });
    }
    this.logger.log(
      JSON.stringify({
        event: 'department.created',
        actorId: actor.sub,
        targetId: department.id,
      }),
    );
    return department;
  }

  async updateDepartment(id: string, input: UpdateDepartmentDto, actor: AuthenticatedUser) {
    const department = await this.findDepartment(id);
    const managerIds = input.managerIds
      ?? (input.managerId !== undefined ? (input.managerId ? [input.managerId] : []) : undefined);
    const managers = managerIds
      ? await Promise.all(managerIds.map((managerId) => this.findManager(managerId)))
      : undefined;
    const update: Partial<Department> = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(managers
        ? { managerIds: managers.map((manager) => manager._id) }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedBy: new Types.ObjectId(actor.sub),
    };
    const updated = await this.departments.updateById(id, { $set: update });
    if (!updated) throw new NotFoundException('Department not found');
    if (input.employeeIds !== undefined) {
      await this.assertDepartmentEmployees(input.employeeIds);
      await this.users.updateMany(
        {
          departmentId: department._id,
          deletedAt: null,
          _id: { $nin: input.employeeIds.map((employeeId) => new Types.ObjectId(employeeId)) },
        },
        { $set: { departmentId: null, updatedBy: new Types.ObjectId(actor.sub) } },
      );
      if (input.employeeIds.length) {
        await this.users.updateMany(
          {
            _id: { $in: input.employeeIds.map((employeeId) => new Types.ObjectId(employeeId)) },
            deletedAt: null,
          },
          { $set: { departmentId: department._id, updatedBy: new Types.ObjectId(actor.sub) } },
        );
      }
    }
    if (managers) {
      for (const manager of managers) {
        await this.users.updateById(manager.id, {
          $set: {
            departmentId: department._id,
            roles: [...new Set([...(manager.roles ?? [manager.role]), UserRole.MANAGER])],
            updatedBy: new Types.ObjectId(actor.sub),
          },
        });
      }
    }
    return updated;
  }

  async deleteDepartment(id: string, actor: AuthenticatedUser) {
    const department = await this.findDepartment(id);
    for (const managerId of department.managerIds ?? []) {
      await this.users.updateById(managerId.toString(), {
        $set: { departmentId: null, updatedBy: new Types.ObjectId(actor.sub) },
      });
    }
    await this.departments.updateById(id, {
      $set: {
        deletedAt: new Date(),
        status: RecordStatus.INACTIVE,
        managerIds: [],
        updatedBy: new Types.ObjectId(actor.sub),
      },
    });
    return { message: 'Department deactivated' };
  }

  async listProjects(actor: AuthenticatedUser, query: PaginationDto) {
    const conditions: FilterQuery<Project>[] = [{ deletedAt: null }];
    if (query.departmentId) {
      conditions.push({ departmentId: new Types.ObjectId(query.departmentId) });
    }
    if (actor.role === UserRole.EMPLOYEE) {
      conditions.push({ memberIds: new Types.ObjectId(actor.sub) });
    } else if (actor.role === UserRole.MANAGER) {
      conditions.push({ $or: [
        { ownerId: new Types.ObjectId(actor.sub) },
        { memberIds: new Types.ObjectId(actor.sub) },
      ] });
    }
    const search = this.searchPattern(query.search);
    if (search) conditions.push({ $or: [{ name: search }, { description: search }] });
    const status = this.matchStatus(query.status, Object.values(ProjectStatus));
    if (status) conditions.push({ status });
    return this.projects.list(
      { $and: conditions },
      query.page,
      query.limit,
      query.sortBy,
      query.sortOrder,
    );
  }

  async createProject(input: CreateProjectDto, actor: AuthenticatedUser) {
    const department = await this.findDepartment(input.departmentId);
    await this.assertManagerDepartment(actor, department._id.toString());
    this.assertDateOrder(input.startDate, input.targetDate, 'Project target date');
    await this.assertProjectMembers(input.memberIds ?? [], department.id);

    const project = await this.projects.create({
      name: input.name.trim(),
      description: input.description?.trim(),
      departmentId: department._id,
      ownerId: new Types.ObjectId(actor.sub),
      memberIds: this.uniqueIds(input.memberIds ?? []),
      startDate: new Date(input.startDate),
      targetDate: new Date(input.targetDate),
      status: input.status ?? ProjectStatus.PLANNING,
      createdBy: new Types.ObjectId(actor.sub),
      updatedBy: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
    this.logger.log(
      JSON.stringify({ event: 'project.created', actorId: actor.sub, targetId: project.id }),
    );
    return project;
  }

  async updateProject(id: string, input: UpdateProjectDto, actor: AuthenticatedUser) {
    const project = await this.findProject(id);
    this.assertProjectManager(project, actor);
    const departmentId = input.departmentId ?? project.departmentId.toString();
    if (input.departmentId) {
      await this.findDepartment(departmentId);
      await this.assertManagerDepartment(actor, departmentId);
    }
    const startDate = input.startDate ?? project.startDate.toISOString();
    const targetDate = input.targetDate ?? project.targetDate.toISOString();
    this.assertDateOrder(startDate, targetDate, 'Project target date');
    if (input.memberIds || input.departmentId) {
      await this.assertProjectMembers(input.memberIds ?? project.memberIds.map((memberId) => memberId.toString()), departmentId);
    }
    const update: Partial<Project> = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.departmentId !== undefined ? { departmentId: new Types.ObjectId(input.departmentId) } : {}),
      ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
      ...(input.targetDate !== undefined ? { targetDate: new Date(input.targetDate) } : {}),
      ...(input.memberIds !== undefined ? { memberIds: this.uniqueIds(input.memberIds) } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedBy: new Types.ObjectId(actor.sub),
    };
    const updated = await this.projects.updateById(id, { $set: update });
    if (!updated) throw new NotFoundException('Project not found');
    return updated;
  }

  async deleteProject(id: string, actor: AuthenticatedUser) {
    const project = await this.findProject(id);
    this.assertProjectManager(project, actor);
    await this.projects.updateById(id, {
      $set: {
        deletedAt: new Date(),
        status: ProjectStatus.CANCELLED,
        updatedBy: new Types.ObjectId(actor.sub),
      },
    });
    return { message: 'Project archived' };
  }

  async listTasks(actor: AuthenticatedUser, query: PaginationDto) {
    const filter: FilterQuery<Task> = { deletedAt: null };
    if (actor.role === UserRole.EMPLOYEE) filter.assigneeId = new Types.ObjectId(actor.sub);
    if (actor.role === UserRole.MANAGER) filter.assignedById = new Types.ObjectId(actor.sub);
    const search = this.searchPattern(query.search);
    if (search) filter.$or = [{ title: search }, { description: search }];
    const status = this.matchStatus(query.status, Object.values(TaskStatus));
    if (status) filter.status = status;
    return this.tasks.list(filter, query.page, query.limit, query.sortBy, query.sortOrder);
  }

  async createTask(input: CreateTaskDto, actor: AuthenticatedUser) {
    const project = await this.findProject(input.projectId);
    this.assertProjectManager(project, actor);
    if (project.status !== ProjectStatus.ACTIVE) {
      throw new BadRequestException('Tasks can only be created for active projects');
    }
    const assignee = await this.findUser(input.assigneeId);
    if (
      assignee.role !== UserRole.EMPLOYEE ||
      assignee.departmentId?.toString() !== project.departmentId.toString()
    ) {
      throw new BadRequestException('Task assignee must be an active employee in the project department');
    }
    if (new Date(input.dueDate) > project.targetDate) {
      throw new BadRequestException('Task due date cannot be later than the project target date');
    }
    const task = await this.tasks.create({
      title: input.title.trim(),
      description: input.description?.trim(),
      projectId: project._id,
      assigneeId: assignee._id,
      assignedById: new Types.ObjectId(actor.sub),
      dueDate: new Date(input.dueDate),
      priority: input.priority,
      status: TaskStatus.TODO,
      createdBy: new Types.ObjectId(actor.sub),
      updatedBy: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
    this.logger.log(
      JSON.stringify({ event: 'task.created', actorId: actor.sub, targetId: task.id }),
    );
    return task;
  }

  async updateTask(id: string, input: UpdateTaskDto, actor: AuthenticatedUser) {
    const task = await this.findTask(id);
    this.assertTaskManager(task, actor);
    const project = await this.findProject(task.projectId.toString());
    if (input.assigneeId) {
      const assignee = await this.findUser(input.assigneeId);
      if (
        assignee.role !== UserRole.EMPLOYEE ||
        assignee.departmentId?.toString() !== project.departmentId.toString()
      ) {
        throw new BadRequestException('Task assignee must be an active employee in the project department');
      }
    }
    if (input.dueDate && new Date(input.dueDate) > project.targetDate) {
      throw new BadRequestException('Task due date cannot be later than the project target date');
    }
    const update: Partial<Task> = {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.assigneeId !== undefined
        ? { assigneeId: new Types.ObjectId(input.assigneeId) }
        : {}),
      ...(input.dueDate !== undefined ? { dueDate: new Date(input.dueDate) } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedBy: new Types.ObjectId(actor.sub),
    };
    const updated = await this.tasks.updateById(id, { $set: update });
    if (!updated) throw new NotFoundException('Task not found');
    return updated;
  }

  async updateTaskStatus(id: string, status: TaskStatus, actor: AuthenticatedUser) {
    const task = await this.findTask(id);
    if (actor.role === UserRole.EMPLOYEE && task.assigneeId.toString() !== actor.sub) {
      throw new ForbiddenException('You can only update tasks assigned to you');
    }
    if (
      actor.role === UserRole.MANAGER &&
      task.assignedById.toString() !== actor.sub
    ) {
      throw new ForbiddenException('You can only update tasks you manage');
    }
    const updated = await this.tasks.updateById(id, {
      $set: { status, updatedBy: new Types.ObjectId(actor.sub) },
    });
    if (!updated) throw new NotFoundException('Task not found');
    return updated;
  }

  async deleteTask(id: string, actor: AuthenticatedUser) {
    const task = await this.findTask(id);
    this.assertTaskManager(task, actor);
    await this.tasks.updateById(id, {
      $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.sub) },
    });
    return { message: 'Task archived' };
  }

  async listTaskComments(taskId: string, actor: AuthenticatedUser, query: PaginationDto) {
    const task = await this.findTask(taskId);
    await this.assertCanAccessTask(task, actor);
    return this.comments.list(
      {
        taskId: task._id,
        deletedAt: null,
        ...(this.searchPattern(query.search)
          ? { body: this.searchPattern(query.search) }
          : {}),
      },
      query.page,
      query.limit,
      query.sortBy,
      query.sortOrder,
    );
  }

  async createTaskComment(
    taskId: string,
    input: CreateTaskCommentDto,
    actor: AuthenticatedUser,
  ) {
    const task = await this.findTask(taskId);
    await this.assertCanAccessTask(task, actor);
    return this.comments.create({
      taskId: task._id,
      authorId: new Types.ObjectId(actor.sub),
      body: input.body.trim(),
      deletedAt: null,
    });
  }

  async listReviews(actor: AuthenticatedUser, query: PaginationDto) {
    const filter: FilterQuery<Review> = { deletedAt: null };
    if (actor.role === UserRole.MANAGER) {
      const department = await this.departments.findOne({
        managerIds: new Types.ObjectId(actor.sub),
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      });
      if (!department) {
        throw new ForbiddenException('Manager is not assigned to an active department');
      }
      const team = await this.users.list(
        {
          departmentId: department._id,
          role: UserRole.EMPLOYEE,
          status: RecordStatus.ACTIVE,
          deletedAt: null,
        },
        1,
        10000,
      );
      filter.$or = [
        { reviewerId: new Types.ObjectId(actor.sub) },
        { employeeId: { $in: team.items.map((employee) => employee._id) } },
      ];
    }
    if (actor.role === UserRole.EMPLOYEE) filter.employeeId = new Types.ObjectId(actor.sub);
    const search = this.searchPattern(query.search);
    if (search) filter.$or = [{ period: search }, { summary: search }];
    const status = this.matchStatus(query.status, Object.values(ReviewStatus));
    if (status) filter.status = status;
    return this.reviews.list(filter, query.page, query.limit, query.sortBy, query.sortOrder);
  }

  async createReview(input: CreateReviewDto, actor: AuthenticatedUser) {
    if (actor.role === UserRole.EMPLOYEE && input.employeeId && input.employeeId !== actor.sub) {
      throw new ForbiddenException('Employees can only create self-reviews');
    }
    const employeeId = actor.role === UserRole.EMPLOYEE ? actor.sub : input.employeeId;
    if (!employeeId) throw new BadRequestException('Employee is required');
    const employee = await this.findUser(employeeId);
    if (employee.role !== UserRole.EMPLOYEE) {
      throw new BadRequestException('Reviews can only be created for employees');
    }
    if (actor.role === UserRole.MANAGER) {
      const departmentId = employee.departmentId?.toString();
      const department = departmentId ? await this.findDepartment(departmentId) : null;
      if (!department?.managerIds?.some((managerId) => managerId.toString() === actor.sub)) {
        throw new ForbiddenException('Managers can only review employees in their department');
      }
    }
    return this.reviews.create({
      employeeId: employee._id,
      reviewerId: new Types.ObjectId(actor.sub),
      period: input.period.trim(),
      score: input.score,
      summary: input.summary.trim(),
      status:
        actor.role === UserRole.EMPLOYEE
          ? ReviewStatus.DRAFT
          : input.status ?? ReviewStatus.DRAFT,
      createdBy: new Types.ObjectId(actor.sub),
      updatedBy: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
  }

  async updateReview(id: string, input: UpdateReviewDto, actor: AuthenticatedUser) {
    const review = await this.reviews.findOne({ _id: id, deletedAt: null });
    if (!review) throw new NotFoundException('Review not found');
    if (actor.role !== UserRole.ADMIN && review.reviewerId.toString() !== actor.sub) {
      throw new ForbiddenException('You can only update reviews you authored');
    }
    if (
      actor.role === UserRole.EMPLOYEE &&
      (review.employeeId.toString() !== actor.sub || review.status !== ReviewStatus.DRAFT)
    ) {
      throw new ForbiddenException('Only your own draft self-review can be updated');
    }
    if (
      actor.role === UserRole.EMPLOYEE &&
      input.status !== undefined &&
      input.status !== ReviewStatus.SUBMITTED
    ) {
      throw new ForbiddenException('Employees can only submit their own draft self-review');
    }
    const update: Partial<Review> = {
      ...(input.score !== undefined ? { score: input.score } : {}),
      ...(input.summary !== undefined ? { summary: input.summary.trim() } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedBy: new Types.ObjectId(actor.sub),
    };
    const updated = await this.reviews.updateById(id, { $set: update });
    if (!updated) throw new NotFoundException('Review not found');
    return updated;
  }

  async listNotifications(actor: AuthenticatedUser, query: PaginationDto) {
    const filter: FilterQuery<Notification> = {
      recipientId: new Types.ObjectId(actor.sub),
      deletedAt: null,
    };
    const search = this.searchPattern(query.search);
    if (search) filter.$or = [{ title: search }, { message: search }];
    return this.notifications.list(
      filter,
      query.page,
      query.limit,
      query.sortBy,
      query.sortOrder,
    );
  }

  async markNotificationRead(id: string, actor: AuthenticatedUser) {
    const notification = await this.notifications.findOne({
      _id: id,
      recipientId: new Types.ObjectId(actor.sub),
      deletedAt: null,
    });
    if (!notification) throw new NotFoundException('Notification not found');
    const updated = await this.notifications.updateById(id, { $set: { readAt: new Date() } });
    if (!updated) throw new NotFoundException('Notification not found');
    return updated;
  }

  async createNotification(input: {
    recipientId: Types.ObjectId;
    title: string;
    message: string;
    category?: string;
  }): Promise<Notification> {
    return this.notifications.create({ ...input, readAt: null, deletedAt: null });
  }

  private async findUser(id: string) {
    const user = await this.users.findOne({
      _id: id,
      status: RecordStatus.ACTIVE,
      deletedAt: null,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async findDepartment(id: string) {
    const department = await this.departments.findOne({ _id: id, deletedAt: null });
    if (!department || department.status !== RecordStatus.ACTIVE) {
      throw new NotFoundException('Department not found');
    }
    return department;
  }

  private async findProject(id: string) {
    const project = await this.projects.findOne({ _id: id, deletedAt: null });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  private async findTask(id: string) {
    const task = await this.tasks.findOne({ _id: id, deletedAt: null });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private async findDepartmentIfSet(id?: string) {
    if (id) await this.findDepartment(id);
  }

  private async assertDepartment(id?: string): Promise<void> {
    await this.findDepartmentIfSet(id);
  }

  private async findManager(id: string) {
    const manager = await this.findUser(id);
    if (!manager.roles?.includes(UserRole.MANAGER) && manager.role !== UserRole.MANAGER) {
      throw new BadRequestException('Department manager must have the Manager role');
    }
    return manager;
  }

  private async assertManagerDepartment(
    actor: AuthenticatedUser,
    departmentId: string,
  ): Promise<void> {
    if (actor.role === UserRole.ADMIN) return;
    const department = await this.findDepartment(departmentId);
    if (actor.role !== UserRole.MANAGER || !department.managerIds?.some((managerId) => managerId.toString() === actor.sub)) {
      throw new ForbiddenException('You can only manage projects in your department');
    }
  }

  private async assertManagerUnassigned(
    _managerId: string,
    _currentDepartmentId?: string,
  ): Promise<void> {
    return;
  }

  private async clearDepartmentManager(
    managerId: Types.ObjectId,
    actorId: string,
  ): Promise<void> {
    const departments = await this.departments.list(
      { managerIds: managerId, deletedAt: null },
      1,
      100,
    );
    for (const department of departments.items) {
      await this.departments.updateById(department.id, {
        $set: {
          managerIds: (department.managerIds ?? []).filter(
            (assignedManagerId) => assignedManagerId.toString() !== managerId.toString(),
          ),
          updatedBy: new Types.ObjectId(actorId),
        },
      });
    }
  }

  private async assertProjectMembers(memberIds: string[], departmentId: string): Promise<void> {
    if (memberIds.length === 0) return;
    const ids = this.uniqueIds(memberIds);
    const matches = await this.users.list(
      {
        _id: { $in: ids },
        $or: [
          { roles: { $in: [UserRole.EMPLOYEE] } },
          { role: UserRole.EMPLOYEE },
        ],
        departmentId: new Types.ObjectId(departmentId),
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      },
      1,
      ids.length,
    );
    if (matches.total !== ids.length) {
      throw new BadRequestException('Every project member must be an active employee in the department');
    }
  }

  private async assertDepartmentEmployees(employeeIds: string[]): Promise<void> {
    if (employeeIds.length === 0) return;
    const ids = this.uniqueIds(employeeIds);
    const matches = await this.users.list(
      {
        _id: { $in: ids },
        $or: [
          { roles: { $in: [UserRole.EMPLOYEE] } },
          { role: UserRole.EMPLOYEE },
        ],
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      },
      1,
      ids.length,
    );
    if (matches.total !== ids.length) {
      throw new BadRequestException('Every assigned employee must be active');
    }
  }

  private async assertCanAccessTask(task: Task, actor: AuthenticatedUser): Promise<void> {
    if (actor.role === UserRole.ADMIN) return;
    if (
      actor.role === UserRole.EMPLOYEE &&
      task.assigneeId.toString() === actor.sub
    ) {
      return;
    }
    if (actor.role === UserRole.MANAGER) {
      if (task.assignedById.toString() === actor.sub) return;
      const project = await this.findProject(task.projectId.toString());
      if (project.ownerId.toString() === actor.sub) return;
    }
    throw new ForbiddenException('You do not have access to this task');
  }

  private assertProjectManager(project: Project, actor: AuthenticatedUser): void {
    if (actor.role === UserRole.ADMIN) return;
    if (
      actor.role === UserRole.MANAGER &&
      project.ownerId.toString() === actor.sub
    ) {
      return;
    }
    throw new ForbiddenException('You do not manage this project');
  }

  private assertTaskManager(task: Task, actor: AuthenticatedUser): void {
    if (actor.role === UserRole.ADMIN) return;
    if (
      actor.role === UserRole.MANAGER &&
      task.assignedById.toString() === actor.sub
    ) {
      return;
    }
    throw new ForbiddenException('You do not manage this task');
  }

  private assertDateOrder(start: string, end: string, endLabel: string): void {
    if (new Date(end).getTime() <= new Date(start).getTime()) {
      throw new BadRequestException(`${endLabel} must be after the start date`);
    }
  }

  private uniqueIds(ids: string[]): Types.ObjectId[] {
    return [...new Set(ids)].map((id) => new Types.ObjectId(id));
  }

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private searchPattern(search?: string): RegExp | undefined {
    if (!search?.trim()) return undefined;
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, 'i');
  }

  private matchStatus<T extends string>(
    status: string | undefined,
    allowed: readonly T[],
  ): T | undefined {
    if (!status) return undefined;
    const match = allowed.find((value) => value === status);
    if (!match) throw new BadRequestException('Status filter is not supported for this resource');
    return match;
  }

  private publicUser(user: UserDocument) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      roles: user.roles?.length ? user.roles : [user.role],
      status: user.status,
      departmentId: user.departmentId?.toString() ?? null,
    };
  }
}

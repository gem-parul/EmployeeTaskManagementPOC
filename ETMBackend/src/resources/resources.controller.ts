import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { MongoIdPipe } from '../common/mongo-id.pipe';
import { UserRole } from '../database/schemas';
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
  UpdateTaskStatusDto,
  UpdateUserDto,
} from './resources.dto';
import { ResourcesService } from './resources.service';

@Controller()
@UseGuards(AccessTokenGuard, RolesGuard)
export class ResourcesController {
  constructor(private readonly resources: ResourcesService) {}

  @Get('departments/:id')
  async getDepartment(
    @Param('id', MongoIdPipe) id: string,
  ) {
    return { success: true, data: await this.resources.getDepartment(id) };
  }

  @Get('users')
  @Roles(UserRole.ADMIN)
  async listUsers(@Query() query: PaginationDto) {
    return { success: true, data: await this.resources.listUsers(query) };
  }

  @Post('users')
  @Roles(UserRole.ADMIN)
  async createUser(
    @Body() input: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.createUser(input, actor) };
  }

  @Patch('users/:id')
  @Roles(UserRole.ADMIN)
  async updateUser(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.updateUser(id, input, actor) };
  }

  @Delete('users/:id')
  @Roles(UserRole.ADMIN)
  async deleteUser(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.deleteUser(id, actor) };
  }

  @Get('departments')
  async listDepartments(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return { success: true, data: await this.resources.listDepartments(actor, query) };
  }

  @Post('departments')
  @Roles(UserRole.ADMIN)
  async createDepartment(
    @Body() input: CreateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.createDepartment(input, actor) };
  }

  @Patch('departments/:id')
  @Roles(UserRole.ADMIN)
  async updateDepartment(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.updateDepartment(id, input, actor) };
  }

  @Delete('departments/:id')
  @Roles(UserRole.ADMIN)
  async deleteDepartment(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.deleteDepartment(id, actor) };
  }

  @Get('projects')
  async listProjects(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return { success: true, data: await this.resources.listProjects(actor, query) };
  }

  @Post('projects')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async createProject(
    @Body() input: CreateProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.createProject(input, actor) };
  }

  @Patch('projects/:id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async updateProject(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.updateProject(id, input, actor) };
  }

  @Delete('projects/:id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async deleteProject(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.deleteProject(id, actor) };
  }

  @Get('tasks')
  async listTasks(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return { success: true, data: await this.resources.listTasks(actor, query) };
  }

  @Post('tasks')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async createTask(
    @Body() input: CreateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.createTask(input, actor) };
  }

  @Patch('tasks/:id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async updateTask(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.updateTask(id, input, actor) };
  }

  @Patch('tasks/:id/status')
  async updateTaskStatus(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateTaskStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return {
      success: true,
      data: await this.resources.updateTaskStatus(id, input.status, actor),
    };
  }

  @Delete('tasks/:id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async deleteTask(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.deleteTask(id, actor) };
  }

  @Get('tasks/:taskId/comments')
  async listTaskComments(
    @Param('taskId', MongoIdPipe) taskId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return {
      success: true,
      data: await this.resources.listTaskComments(taskId, actor, query),
    };
  }

  @Post('tasks/:taskId/comments')
  async createTaskComment(
    @Param('taskId', MongoIdPipe) taskId: string,
    @Body() input: CreateTaskCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return {
      success: true,
      data: await this.resources.createTaskComment(taskId, input, actor),
    };
  }

  @Get('reviews')
  async listReviews(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return { success: true, data: await this.resources.listReviews(actor, query) };
  }

  @Post('reviews')
  async createReview(
    @Body() input: CreateReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.createReview(input, actor) };
  }

  @Patch('reviews/:id')
  async updateReview(
    @Param('id', MongoIdPipe) id: string,
    @Body() input: UpdateReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.updateReview(id, input, actor) };
  }

  @Get('notifications')
  async listNotifications(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationDto,
  ) {
    return { success: true, data: await this.resources.listNotifications(actor, query) };
  }

  @Patch('notifications/:id/read')
  async markNotificationRead(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { success: true, data: await this.resources.markNotificationRead(id, actor) };
  }
}

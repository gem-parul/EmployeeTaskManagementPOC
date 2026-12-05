import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AuthenticatedUser } from '../auth/auth.types';
import { UserRole } from '../database/schemas';
import { ReportRangeDto } from './analytics.dto';
import { AnalyticsRepository } from './analytics.repository';

@Injectable()
export class AnalyticsService {
  constructor(private readonly analytics: AnalyticsRepository) {}

  async dashboard(actor: AuthenticatedUser) {
    if (actor.role === UserRole.ADMIN) {
      return this.analytics.adminDashboard();
    }
    if (actor.role === UserRole.MANAGER) {
      const result = await this.analytics.managerDashboard(
        new Types.ObjectId(actor.sub),
        new Date(),
      );
      if (!result) throw new ForbiddenException('Manager is not assigned to an active department');
      return result;
    }
    return this.analytics.employeeDashboard(new Types.ObjectId(actor.sub), new Date());
  }

  async taskReport(actor: AuthenticatedUser) {
    if (actor.role === UserRole.ADMIN) return this.analytics.taskReport();
    if (actor.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Task reports are available to Admins and Managers');
    }
    const departmentId = await this.analytics.findManagedDepartmentId(
      new Types.ObjectId(actor.sub),
    );
    if (!departmentId) throw new ForbiddenException('Manager is not assigned to an active department');
    return this.analytics.taskReport(departmentId);
  }

  departmentReport() {
    return this.analytics.departmentReport();
  }

  async exportTasks(actor: AuthenticatedUser, range: ReportRangeDto): Promise<string> {
    const from = range.from ? new Date(range.from) : undefined;
    const to = range.to ? new Date(range.to) : undefined;
    if (from && to && from.getTime() >= to.getTime()) {
      throw new BadRequestException('The report end date must be after the start date');
    }
    if (from && to && to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
      throw new BadRequestException('Report date range cannot exceed 366 days');
    }

    const filter: {
      dueDate?: { $gte?: Date; $lte?: Date };
      departmentId?: Types.ObjectId;
    } = {};
    if (from || to) {
      filter.dueDate = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    }
    if (actor.role === UserRole.MANAGER) {
      const departmentId = await this.analytics.findManagedDepartmentId(
        new Types.ObjectId(actor.sub),
      );
      if (!departmentId) {
        throw new ForbiddenException('Manager is not assigned to an active department');
      }
      filter.departmentId = departmentId;
    } else if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Task exports are available to Admins and Managers');
    }

    const tasks = await this.analytics.tasksForExport(filter);
    const headings = ['Task ID', 'Title', 'Status', 'Priority', 'Due Date', 'Project ID', 'Assignee ID'];
    const rows = tasks.map((task) => [
      task._id.toString(),
      task.title,
      task.status,
      task.priority,
      task.dueDate.toISOString(),
      task.projectId.toString(),
      task.assigneeId.toString(),
    ]);
    return [headings, ...rows].map((row) => row.map((field) => this.csvField(field)).join(',')).join('\r\n');
  }

  private csvField(value: string): string {
    const safeValue = /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
}

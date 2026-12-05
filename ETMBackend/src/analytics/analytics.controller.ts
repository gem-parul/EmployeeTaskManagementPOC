import {
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../database/schemas';
import { AnalyticsService } from './analytics.service';
import { ReportRangeDto } from './analytics.dto';

@Controller()
@UseGuards(AccessTokenGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() actor: AuthenticatedUser) {
    return { success: true, data: await this.analytics.dashboard(actor) };
  }

  @Get('reports/tasks')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async taskReport(@CurrentUser() actor: AuthenticatedUser) {
    return { success: true, data: await this.analytics.taskReport(actor) };
  }

  @Get('reports/departments')
  @Roles(UserRole.ADMIN)
  async departmentReport() {
    return { success: true, data: await this.analytics.departmentReport() };
  }

  @Get('reports/tasks/export')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async exportTasks(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() range: ReportRangeDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="task-report.csv"');
    return this.analytics.exportTasks(actor, range);
  }
}

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Department,
  Project,
  ProjectStatus,
  RecordStatus,
  Review,
  ReviewStatus,
  Task,
  TaskStatus,
  User,
  UserRole,
} from '../database/schemas';

export interface DepartmentSummary {
  _id: Types.ObjectId;
  name: string;
  code: string;
  employeeCount: number;
  status?: RecordStatus;
}

export interface CountByStatus {
  _id: string;
  count: number;
}

export interface TeamReviewScore {
  _id: Types.ObjectId;
  averageScore: number;
  reviewCount: number;
}

@Injectable()
export class AnalyticsRepository {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Department.name) private readonly departments: Model<Department>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
  ) {}

  async adminDashboard() {
    const [totalEmployees, activeProjects, pendingTasks, departments] = await Promise.all([
      this.users.countDocuments({
        role: UserRole.EMPLOYEE,
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      }),
      this.projects.countDocuments({
        status: ProjectStatus.ACTIVE,
        deletedAt: null,
      }),
      this.tasks.countDocuments({
        status: { $ne: TaskStatus.COMPLETED },
        deletedAt: null,
      }),
      this.departments.aggregate<DepartmentSummary>([
        { $match: { status: RecordStatus.ACTIVE, deletedAt: null } },
        {
          $lookup: {
            from: 'users',
            let: { departmentId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$departmentId', '$$departmentId'] },
                  role: UserRole.EMPLOYEE,
                  status: RecordStatus.ACTIVE,
                  deletedAt: null,
                },
              },
              { $count: 'count' },
            ],
            as: 'employeeMetrics',
          },
        },
        {
          $project: {
            name: 1,
            code: 1,
            employeeCount: {
              $ifNull: [{ $arrayElemAt: ['$employeeMetrics.count', 0] }, 0],
            },
          },
        },
        { $sort: { name: 1 } },
      ]),
    ]);
    return { totalEmployees, activeProjects, pendingTasks, departments };
  }

  async managerDashboard(managerId: Types.ObjectId, now: Date) {
    const department = await this.departments.findOne({
      managerIds: managerId,
      status: RecordStatus.ACTIVE,
      deletedAt: null,
    });
    if (!department) return null;
    const departmentId = department._id;

    const [projects, teamMembers] = await Promise.all([
      this.projects
        .find({
          departmentId,
          deletedAt: null,
          status: { $nin: [ProjectStatus.COMPLETED, ProjectStatus.CANCELLED] },
        })
        .select('name status startDate targetDate')
        .sort({ targetDate: 1 })
        .limit(100)
        .lean()
        .exec(),
      this.users
        .find({
          departmentId,
          role: UserRole.EMPLOYEE,
          status: RecordStatus.ACTIVE,
          deletedAt: null,
        })
        .select('_id fullName')
        .lean()
        .exec(),
    ]);
    const projectIds = projects.map((project) => project._id);
    const memberIds = teamMembers.map((member) => member._id);
    const [taskStatuses, delayedTasks, reviewScores] = await Promise.all([
      this.tasks.aggregate<CountByStatus>([
        { $match: { projectId: { $in: projectIds }, deletedAt: null } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.tasks.countDocuments({
        projectId: { $in: projectIds },
        dueDate: { $lt: now },
        status: { $ne: TaskStatus.COMPLETED },
        deletedAt: null,
      }),
      this.reviews.aggregate<TeamReviewScore>([
        {
          $match: {
            employeeId: { $in: memberIds },
            status: { $in: [ReviewStatus.SUBMITTED, ReviewStatus.ACKNOWLEDGED] },
            deletedAt: null,
          },
        },
        {
          $group: {
            _id: '$employeeId',
            averageScore: { $avg: '$score' },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totalTasks = taskStatuses.reduce((total, item) => total + item.count, 0);
    const completedTasks =
      taskStatuses.find((item) => item._id === TaskStatus.COMPLETED)?.count ?? 0;
    const reviewByEmployee = new Map(
      reviewScores.map((review) => [review._id.toString(), review]),
    );
    return {
      department: { id: department.id, name: department.name },
      teamProgress: {
        totalTasks,
        completedTasks,
        completionPercent:
          totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
        tasksByStatus: taskStatuses,
      },
      delayedTasks,
      assignedProjects: projects,
      teamPerformance: teamMembers.map((member) => {
        const score = reviewByEmployee.get(member._id.toString());
        return {
          employeeId: member._id,
          fullName: member.fullName,
          averageScore: score?.averageScore ?? null,
          reviewCount: score?.reviewCount ?? 0,
        };
      }),
    };
  }

  async employeeDashboard(employeeId: Types.ObjectId, now: Date) {
    const [tasks, pendingTasks, upcomingDeadlines, performance] = await Promise.all([
      this.tasks
        .find({ assigneeId: employeeId, deletedAt: null })
        .select('title projectId dueDate priority status')
        .sort({ dueDate: 1 })
        .limit(20)
        .lean()
        .exec(),
      this.tasks.countDocuments({
        assigneeId: employeeId,
        status: { $ne: TaskStatus.COMPLETED },
        deletedAt: null,
      }),
      this.tasks.countDocuments({
        assigneeId: employeeId,
        dueDate: { $gte: now, $lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) },
        status: { $ne: TaskStatus.COMPLETED },
        deletedAt: null,
      }),
      this.reviews.aggregate<TeamReviewScore>([
        {
          $match: {
            employeeId,
            status: { $in: [ReviewStatus.SUBMITTED, ReviewStatus.ACKNOWLEDGED] },
            deletedAt: null,
          },
        },
        {
          $group: {
            _id: '$employeeId',
            averageScore: { $avg: '$score' },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
    ]);
    return {
      tasks,
      pendingTasks,
      upcomingDeadlines,
      performanceSummary: {
        averageScore: performance[0]?.averageScore ?? null,
        reviewCount: performance[0]?.reviewCount ?? 0,
      },
    };
  }

  async taskReport(departmentId?: Types.ObjectId) {
    const projectFilter = departmentId ? { departmentId, deletedAt: null } : { deletedAt: null };
    const projects = await this.projects.find(projectFilter).select('_id').lean().exec();
    return this.tasks.aggregate<CountByStatus>([
      {
        $match: {
          projectId: { $in: projects.map((project) => project._id) },
          deletedAt: null,
        },
      },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
  }

  async findManagedDepartmentId(managerId: Types.ObjectId): Promise<Types.ObjectId | null> {
    const department = await this.departments
      .findOne({
        managerIds: managerId,
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      })
      .select('_id')
      .exec();
    return department?._id ?? null;
  }

  async departmentReport() {
    return this.departments.aggregate<DepartmentSummary>([
      { $match: { deletedAt: null } },
      {
        $lookup: {
          from: 'users',
          let: { departmentId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$departmentId', '$$departmentId'] },
                role: UserRole.EMPLOYEE,
                status: RecordStatus.ACTIVE,
                deletedAt: null,
              },
            },
            { $count: 'count' },
          ],
          as: 'employeeMetrics',
        },
      },
      {
        $project: {
          name: 1,
          code: 1,
          status: 1,
          employeeCount: {
            $ifNull: [{ $arrayElemAt: ['$employeeMetrics.count', 0] }, 0],
          },
        },
      },
      { $sort: { name: 1 } },
    ]);
  }

  async tasksForExport(
    filter: {
      dueDate?: { $gte?: Date; $lte?: Date };
      departmentId?: Types.ObjectId;
      assignedById?: Types.ObjectId;
      assigneeId?: Types.ObjectId;
    },
  ) {
    let projectIds: Types.ObjectId[] | undefined;
    if (filter.departmentId) {
      const projects = await this.projects
        .find({ departmentId: filter.departmentId, deletedAt: null })
        .select('_id')
        .lean()
        .exec();
      projectIds = projects.map((project) => project._id);
    }
    const { departmentId: _departmentId, ...taskFilter } = filter;
    return this.tasks
      .find({
        ...taskFilter,
        ...(projectIds ? { projectId: { $in: projectIds } } : {}),
        deletedAt: null,
      })
      .select('title status priority dueDate projectId assigneeId')
      .sort({ dueDate: 1 })
      .limit(10000)
      .lean()
      .exec();
  }
}

export type RecordStatus = 'Active' | 'Inactive';
export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
export type TaskStatus = 'To Do' | 'In Progress' | 'Blocked' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type ReviewStatus = 'Draft' | 'Submitted' | 'Acknowledged';

export interface PageResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface UserRecord {
  _id: string;
  fullName: string;
  email: string;
  role: 'Admin' | 'Manager' | 'Employee';
  roles: ('Admin' | 'Manager' | 'Employee')[];
  departmentId: string | null;
  status: RecordStatus;
}

export interface DepartmentRecord {
  _id: string;
  name: string;
  code: string;
  description?: string;
  managerId: string | null;
  managerIds: string[];
  status: RecordStatus;
}

export interface ProjectRecord {
  _id: string;
  name: string;
  description?: string;
  departmentId: string;
  ownerId: string;
  memberIds: string[];
  startDate: string;
  targetDate: string;
  status: ProjectStatus;
}

export interface TaskRecord {
  _id: string;
  title: string;
  description?: string;
  projectId: string;
  assigneeId: string;
  assignedById: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
}

export interface TaskCommentRecord {
  _id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface ReviewRecord {
  _id: string;
  employeeId: string;
  reviewerId: string;
  period: string;
  score: number;
  summary: string;
  status: ReviewStatus;
  createdAt: string;
}

export interface DepartmentMetric {
  _id: string;
  name: string;
  code: string;
  employeeCount: number;
}

export interface AdminDashboardData {
  totalEmployees: number;
  activeProjects: number;
  pendingTasks: number;
  departments: DepartmentMetric[];
}

export interface ManagerDashboardData {
  department: { id: string; name: string };
  teamProgress: {
    totalTasks: number;
    completedTasks: number;
    completionPercent: number;
    tasksByStatus: Array<{ _id: string; count: number }>;
  };
  delayedTasks: number;
  assignedProjects: Array<Pick<ProjectRecord, '_id' | 'name' | 'status' | 'startDate' | 'targetDate'>>;
  teamPerformance: Array<{
    employeeId: string;
    fullName: string;
    averageScore: number | null;
    reviewCount: number;
  }>;
}

export interface EmployeeDashboardData {
  tasks: Array<Pick<TaskRecord, '_id' | 'title' | 'projectId' | 'dueDate' | 'priority' | 'status'>>;
  pendingTasks: number;
  upcomingDeadlines: number;
  performanceSummary: { averageScore: number | null; reviewCount: number };
}

export interface StatusMetric {
  _id: string;
  count: number;
}

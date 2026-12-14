import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";

export enum UserRole {
  ADMIN = "Admin",
  MANAGER = "Manager",
  EMPLOYEE = "Employee",
}

export enum RecordStatus {
  ACTIVE = "Active",
  INACTIVE = "Inactive",
}

export enum ProjectStatus {
  PLANNING = "Planning",
  ACTIVE = "Active",
  ON_HOLD = "On Hold",
  COMPLETED = "Completed",
  CANCELLED = "Cancelled",
}

export enum TaskStatus {
  TODO = "To Do",
  IN_PROGRESS = "In Progress",
  BLOCKED = "Blocked",
  COMPLETED = "Completed",
}

export enum TaskPriority {
  LOW = "Low",
  MEDIUM = "Medium",
  HIGH = "High",
  URGENT = "Urgent",
}

export enum ReviewStatus {
  DRAFT = "Draft",
  SUBMITTED = "Submitted",
  ACKNOWLEDGED = "Acknowledged",
}

@Schema({
  timestamps: true,
  collection: "users",
  versionKey: false,
  strict: "throw",
})
export class User {
  @Prop({ required: true, trim: true, maxlength: 100 })
  fullName!: string;

  @Prop({
    required: true,
    lowercase: true,
    trim: true,
    unique: true,
    maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  })
  email!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ required: true, enum: UserRole, default: UserRole.EMPLOYEE })
  role!: UserRole;

  @Prop({ type: [String], enum: UserRole, default: [UserRole.EMPLOYEE] })
  roles!: UserRole[];

  @Prop({ type: Boolean, default: false })
  canSwitchRoles!: boolean;

  @Prop({ type: Types.ObjectId, ref: "Department", default: null })
  departmentId!: Types.ObjectId | null;

  @Prop({ enum: RecordStatus, default: RecordStatus.ACTIVE })
  status!: RecordStatus;

  @Prop({ required: true, default: 0, min: 0 })
  authVersion!: number;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  createdBy!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  updatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ departmentId: 1, role: 1, status: 1 });
UserSchema.index({ deletedAt: 1, status: 1 });

@Schema({
  timestamps: true,
  collection: "departments",
  versionKey: false,
  strict: "throw",
})
export class Department {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    maxlength: 20,
  })
  code!: string;

  @Prop({ trim: true, maxlength: 500 })
  description?: string;

  @Prop({ type: [{ type: Types.ObjectId, ref: "User" }], default: [] })
  managerIds!: Types.ObjectId[];

  @Prop({ enum: RecordStatus, default: RecordStatus.ACTIVE })
  status!: RecordStatus;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  createdBy!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  updatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type DepartmentDocument = HydratedDocument<Department>;
export const DepartmentSchema = SchemaFactory.createForClass(Department);
DepartmentSchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
    partialFilterExpression: { deletedAt: null },
  },
);
DepartmentSchema.index(
  { code: 1 },
  {
    unique: true,
    partialFilterExpression: { deletedAt: null },
  },
);
DepartmentSchema.index({ managerIds: 1, status: 1 });

@Schema({
  timestamps: true,
  collection: "projects",
  versionKey: false,
  strict: "throw",
})
export class Project {
  @Prop({ required: true, trim: true, maxlength: 150 })
  name!: string;

  @Prop({ trim: true, maxlength: 2000 })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: "Department", required: true })
  departmentId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: [{ type: Types.ObjectId, ref: "User" }], default: [] })
  memberIds!: Types.ObjectId[];

  @Prop({ required: true })
  startDate!: Date;

  @Prop({ required: true })
  targetDate!: Date;

  @Prop({ enum: ProjectStatus, default: ProjectStatus.PLANNING })
  status!: ProjectStatus;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  createdBy!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  updatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type ProjectDocument = HydratedDocument<Project>;
export const ProjectSchema = SchemaFactory.createForClass(Project);
ProjectSchema.index({ departmentId: 1, status: 1 });
ProjectSchema.index({ ownerId: 1, status: 1 });
ProjectSchema.index({ targetDate: 1, status: 1 });

@Schema({
  timestamps: true,
  collection: "tasks",
  versionKey: false,
  strict: "throw",
})
export class Task {
  @Prop({ required: true, trim: true, maxlength: 150 })
  title!: string;

  @Prop({ trim: true, maxlength: 4000 })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: "Project", required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  assigneeId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  assignedById!: Types.ObjectId;

  @Prop({ required: true })
  dueDate!: Date;

  @Prop({ enum: TaskPriority, default: TaskPriority.MEDIUM })
  priority!: TaskPriority;

  @Prop({ enum: TaskStatus, default: TaskStatus.TODO })
  status!: TaskStatus;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  createdBy!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  updatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type TaskDocument = HydratedDocument<Task>;
export const TaskSchema = SchemaFactory.createForClass(Task);
TaskSchema.index({ assigneeId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ projectId: 1, status: 1 });
TaskSchema.index({ assignedById: 1, createdAt: -1 });

@Schema({
  timestamps: true,
  collection: "taskComments",
  versionKey: false,
  strict: "throw",
})
export class TaskComment {
  @Prop({ type: Types.ObjectId, ref: "Task", required: true })
  taskId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  authorId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 2000 })
  body!: string;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type TaskCommentDocument = HydratedDocument<TaskComment>;
export const TaskCommentSchema = SchemaFactory.createForClass(TaskComment);
TaskCommentSchema.index({ taskId: 1, createdAt: -1 });
TaskCommentSchema.index({ authorId: 1, createdAt: -1 });

@Schema({
  timestamps: true,
  collection: "reviews",
  versionKey: false,
  strict: "throw",
})
export class Review {
  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  employeeId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  reviewerId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 100 })
  period!: string;

  @Prop({ required: true, min: 1, max: 5 })
  score!: number;

  @Prop({ required: true, trim: true, maxlength: 4000 })
  summary!: string;

  @Prop({ enum: ReviewStatus, default: ReviewStatus.DRAFT })
  status!: ReviewStatus;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  createdBy!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: "User", default: null })
  updatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type ReviewDocument = HydratedDocument<Review>;
export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ employeeId: 1, period: 1, status: 1 });
ReviewSchema.index({ reviewerId: 1, createdAt: -1 });
ReviewSchema.index(
  { employeeId: 1, reviewerId: 1, period: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);

@Schema({
  timestamps: true,
  collection: "notifications",
  versionKey: false,
  strict: "throw",
})
export class Notification {
  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  recipientId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 150 })
  title!: string;

  @Prop({ required: true, trim: true, maxlength: 1000 })
  message!: string;

  @Prop({ trim: true, maxlength: 100 })
  category?: string;

  @Prop({ type: Date, default: null })
  readAt!: Date | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}
export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });

@Schema({ timestamps: true, collection: "authSessions", versionKey: false })
export class AuthSession {
  @Prop({ type: Types.ObjectId, ref: "User", required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, unique: true, select: false })
  tokenHash!: string;

  @Prop({ required: true, expires: 0 })
  expiresAt!: Date;
}
export type AuthSessionDocument = HydratedDocument<AuthSession>;
export const AuthSessionSchema = SchemaFactory.createForClass(AuthSession);
AuthSessionSchema.index({ userId: 1, createdAt: -1 });

@Schema({ timestamps: true, collection: "passwordResets", versionKey: false })
export class PasswordReset {
  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, unique: true, select: false })
  tokenHash!: string;

  @Prop({ required: true, expires: 0 })
  expiresAt!: Date;
}
export type PasswordResetDocument = HydratedDocument<PasswordReset>;
export const PasswordResetSchema = SchemaFactory.createForClass(PasswordReset);
PasswordResetSchema.index({ userId: 1, createdAt: -1 });

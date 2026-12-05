import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { hash } from 'bcryptjs';
import mongoose from 'mongoose';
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
  RecordStatus,
  Review,
  ReviewSchema,
  Task,
  TaskComment,
  TaskCommentSchema,
  TaskSchema,
  User,
  UserRole,
  UserSchema,
} from '../src/database/schemas';

loadEnv();

interface SeedConfig {
  email: string;
  password: string;
}

function requiredValue(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`${key} is required to seed accounts`);
  return value;
}

function readCredentials(emailKey: string, passwordKey: string): SeedConfig {
  const email = requiredValue(emailKey).toLowerCase();
  const password = requiredValue(passwordKey);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`${emailKey} must be a valid email address`);
  }
  if (
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72 ||
    !/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(password)
  ) {
    throw new Error(`${passwordKey} must be 12+ characters, no more than 72 UTF-8 bytes, and include mixed case, a number, and a symbol`);
  }
  return { email, password };
}

async function seed(): Promise<void> {
  const uri = requiredValue('MONGODB_URI');
  const admin = readCredentials('SEED_ADMIN_EMAIL', 'SEED_ADMIN_PASSWORD');
  const manager = readCredentials('SEED_MANAGER_EMAIL', 'SEED_MANAGER_PASSWORD');
  if (admin.email === manager.email) {
    throw new Error('Seed administrator and manager must use different email addresses');
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });

  const departmentModel = mongoose.model(Department.name, DepartmentSchema);
  const userModel = mongoose.model(User.name, UserSchema);
  const models = [
    userModel,
    departmentModel,
    mongoose.model(Project.name, ProjectSchema),
    mongoose.model(Task.name, TaskSchema),
    mongoose.model(TaskComment.name, TaskCommentSchema),
    mongoose.model(Review.name, ReviewSchema),
    mongoose.model(Notification.name, NotificationSchema),
    mongoose.model(AuthSession.name, AuthSessionSchema),
    mongoose.model(PasswordReset.name, PasswordResetSchema),
  ];
  await Promise.all(models.map((model) => model.createIndexes()));

  const sampleDepartments = [
    { name: 'Engineering', code: 'ENG', description: 'Product engineering' },
    { name: 'Human Resources', code: 'HR', description: 'People operations' },
    { name: 'Finance', code: 'FIN', description: 'Finance and accounting' },
  ];
  const departments = await Promise.all(
    sampleDepartments.map(({ name, code, description }) =>
      departmentModel.findOneAndUpdate(
        { code },
        {
          $set: { status: RecordStatus.ACTIVE, deletedAt: null },
          $setOnInsert: { name, code, description },
        },
        { upsert: true, new: true, runValidators: true },
      ),
    ),
  );
  const department = departments[0];
  if (!department || departments.some((item) => !item)) {
    throw new Error('Failed to create sample departments');
  }

  const [adminPasswordHash, managerPasswordHash] = await Promise.all([
    hash(admin.password, 12),
    hash(manager.password, 12),
  ]);
  const designatedAdmin = admin.email === 'parulsahni3282@gmail.com';
  const [adminUser, managerUser] = await Promise.all([
    userModel.findOneAndUpdate(
      { email: admin.email },
      {
        ...(designatedAdmin
          ? {
              $set: {
                fullName: 'Parul Sahni',
                passwordHash: adminPasswordHash,
                role: UserRole.ADMIN,
                roles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE],
                canSwitchRoles: true,
                departmentId: department._id,
                status: RecordStatus.ACTIVE,
                deletedAt: null,
              },
            }
          : {}),
        $setOnInsert: designatedAdmin
          ? { email: admin.email }
          : {
              fullName: 'System Administrator',
              email: admin.email,
              passwordHash: adminPasswordHash,
              role: UserRole.ADMIN,
              canSwitchRoles: false,
              departmentId: null,
              status: RecordStatus.ACTIVE,
            },
      },
      { upsert: true, new: true, runValidators: true },
    ),
    userModel.findOneAndUpdate(
      { email: manager.email },
      {
        $set: {
          role: UserRole.MANAGER,
          roles: [UserRole.MANAGER],
          departmentId: department._id,
          status: RecordStatus.ACTIVE,
          deletedAt: null,
        },
        $setOnInsert: {
          fullName: 'Department Manager',
          email: manager.email,
          passwordHash: managerPasswordHash,
        },
      },
      { upsert: true, new: true, runValidators: true },
    ),
  ]);
  if (!adminUser || !managerUser) throw new Error('Failed to create seed users');

  if (designatedAdmin) {
    if (adminUser.role !== UserRole.ADMIN || adminUser.status !== RecordStatus.ACTIVE || adminUser.deletedAt) {
      throw new Error('The seed administrator already exists but is not an active Admin; no privileges were granted');
    }
    await userModel.updateOne(
      { _id: adminUser._id, role: UserRole.ADMIN, status: RecordStatus.ACTIVE, deletedAt: null },
      { $set: {
        canSwitchRoles: true,
        roles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE],
        ...(adminUser.departmentId ? {} : { departmentId: department._id }),
      } },
    );
  }
  await departmentModel.updateOne(
    { _id: department._id },
    { $set: { managerId: managerUser._id } },
  );
  console.info('Seed completed: Engineering department, administrator, and manager.');
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error instanceof Error ? error.message : 'Unexpected error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

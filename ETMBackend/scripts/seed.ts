import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { hash } from "bcryptjs";
import mongoose from "mongoose";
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
  ProjectStatus,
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
} from "../src/database/schemas";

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
    Buffer.byteLength(password, "utf8") > 72 ||
    !/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(password)
  ) {
    throw new Error(
      `${passwordKey} must be 12+ characters, no more than 72 UTF-8 bytes, and include mixed case, a number, and a symbol`,
    );
  }
  return { email, password };
}

async function seed(): Promise<void> {
  const uri = requiredValue("MONGODB_URI");
  const admin = readCredentials("SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD");
  const manager = readCredentials(
    "SEED_MANAGER_EMAIL",
    "SEED_MANAGER_PASSWORD",
  );
  if (admin.email === manager.email) {
    throw new Error(
      "Seed administrator and manager must use different email addresses",
    );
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
  await departmentModel.syncIndexes();
  await departmentModel.updateMany(
    { managerId: { $type: "objectId" } },
    [
      {
        $set: {
          managerIds: ["$managerId"],
        },
      },
      { $unset: ["managerId"] },
    ],
  );
  await Promise.all(models.map((model) => model.createIndexes()));

  const sampleDepartments = [
    { name: "Northstar Financial", code: "NSF", description: "Client delivery council for financial platforms" },
    { name: "Helix Health Systems", code: "HHS", description: "Client delivery council for healthcare technology" },
    { name: "BluePeak Commerce", code: "BPC", description: "Client delivery council for digital commerce" },
    { name: "Vertex Logistics", code: "VLG", description: "Client delivery council for logistics and supply chain" },
    { name: "Asteria Energy", code: "AEG", description: "Client delivery council for energy operations" },
    { name: "Meridian Telecom", code: "MTL", description: "Client delivery council for telecommunications" },
    { name: "Orbit Education", code: "OED", description: "Client delivery council for learning platforms" },
    { name: "SilverOak Insurance", code: "SOI", description: "Client delivery council for insurance systems" },
    { name: "Redwood Mobility", code: "RWM", description: "Client delivery council for mobility technology" },
    { name: "CloudForge Media", code: "CFM", description: "Client delivery council for media and streaming" },
    { name: "Pioneer Capital", code: "PCI", description: "Client delivery council for investment operations" },
    { name: "Nova Public Sector", code: "NPS", description: "Client delivery council for public services" },
    { name: "Greenleaf Retail", code: "GLR", description: "Client delivery council for retail transformation" },
    { name: "Quantum Aerospace", code: "QAS", description: "Client delivery council for aerospace programs" },
    { name: "Harbor Hospitality", code: "HHP", description: "Client delivery council for hospitality platforms" },
    { name: "Clearwater Analytics", code: "CWA", description: "Client delivery council for analytics and BI" },
    { name: "Summit Automotive", code: "SAT", description: "Client delivery council for automotive technology" },
    { name: "BrightPath Pharma", code: "BPP", description: "Client delivery council for pharmaceutical systems" },
    { name: "IronGate Security", code: "IGS", description: "Client delivery council for cybersecurity" },
    { name: "Atlas Manufacturing", code: "AMF", description: "Client delivery council for industrial manufacturing" },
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
    throw new Error("Failed to create sample departments");
  }

  const [adminPasswordHash, managerPasswordHash] = await Promise.all([
    hash(admin.password, 12),
    hash(manager.password, 12),
  ]);
  const designatedAdmin = admin.email === "parulsahni3282@gmail.com";
  const [adminUser, managerUser] = await Promise.all([
    userModel.findOneAndUpdate(
      { email: admin.email },
      {
        ...(designatedAdmin
          ? {
              $set: {
                fullName: "Parul Sahni",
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
              fullName: "System Administrator",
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
          fullName: "Department Manager",
          email: manager.email,
          passwordHash: managerPasswordHash,
        },
      },
      { upsert: true, new: true, runValidators: true },
    ),
  ]);
  if (!adminUser || !managerUser)
    throw new Error("Failed to create seed users");

  if (designatedAdmin) {
    if (
      adminUser.role !== UserRole.ADMIN ||
      adminUser.status !== RecordStatus.ACTIVE ||
      adminUser.deletedAt
    ) {
      throw new Error(
        "The seed administrator already exists but is not an active Admin; no privileges were granted",
      );
    }
    await userModel.updateOne(
      {
        _id: adminUser._id,
        role: UserRole.ADMIN,
        status: RecordStatus.ACTIVE,
        deletedAt: null,
      },
      {
        $set: {
          canSwitchRoles: true,
          roles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE],
          ...(adminUser.departmentId ? {} : { departmentId: department._id }),
        },
      },
    );
  }
  await departmentModel.updateOne(
    { _id: department._id },
    { $set: { managerIds: [managerUser._id] } },
  );

  const demoPasswordHash = await hash("Employee@123456", 12);
  const departmentByCode = new Map(
    departments.map((item) => [item.code, item]),
  );

  const managerProfiles = [
    ["Priya Sharma", "priya.sharma@example.com"],
    ["Rahul Verma", "rahul.verma@example.com"],
    ["Ananya Iyer", "ananya.iyer@example.com"],
    ["Vikram Singh", "vikram.singh@example.com"],
    ["Neha Kapoor", "neha.kapoor@example.com"],
    ["Arjun Mehta", "arjun.mehta@example.com"],
    ["Rhea Nanda", "rhea.nanda@example.com"],
    ["Kabir Malhotra", "kabir.malhotra@example.com"],
    ["Meera Joshi", "meera.joshi@example.com"],
    ["Dev Anand", "dev.anand@example.com"],
    ["Ishita Bose", "ishita.bose@example.com"],
    ["Samar Khanna", "samar.khanna@example.com"],
    ["Tanya Rao", "tanya.rao@example.com"],
    ["Aditya Menon", "aditya.menon@example.com"],
    ["Leena D'Souza", "leena.dsouza@example.com"],
    ["Kunal Batra", "kunal.batra@example.com"],
    ["Nisha Patel", "nisha.patel@example.com"],
    ["Rohan Kulkarni", "rohan.kulkarni@example.com"],
    ["Sonia Gill", "sonia.gill@example.com"],
    ["Vishal Ahuja", "vishal.ahuja@example.com"],
  ] as const;

  const managerUsers = new Map<string, typeof managerUser>();
  for (let index = 0; index < sampleDepartments.length; index += 1) {
    const client = sampleDepartments[index];
    const [fullName, email] = managerProfiles[index];
    const managedDepartment = departmentByCode.get(client.code);
    if (!managedDepartment) continue;
    const managerProfile = await userModel.findOneAndUpdate(
      { email },
      {
        $set: {
          fullName,
          email,
          passwordHash: demoPasswordHash,
          role: UserRole.MANAGER,
          roles: [UserRole.MANAGER],
          departmentId: managedDepartment._id,
          status: RecordStatus.ACTIVE,
          deletedAt: null,
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    managerUsers.set(client.code, managerProfile);
    await departmentModel.updateOne(
      { _id: managedDepartment._id },
      { $set: { managerIds: [managerProfile._id] } },
    );
  }

  const firstNames = [
    "Aarav", "Aditi", "Akash", "Anika", "Arnav", "Diya", "Harsh", "Ishita",
    "Kabir", "Kavya", "Krishna", "Lakshmi", "Meera", "Nikhil", "Pooja",
    "Riya", "Rohan", "Saanvi", "Samarth", "Shreya", "Tanvi", "Varun",
    "Vedika", "Vihaan", "Maya", "Arjun", "Neha", "Yash", "Ira", "Advait",
  ];
  const lastNames = [
    "Patel", "Rao", "Gupta", "Das", "Reddy", "Nair", "Jain", "Bose",
    "Malhotra", "Menon", "Shah", "Pillai", "Joshi", "Kumar", "Sethi",
    "Bhat", "Agarwal", "Chatterjee", "Tiwari", "Ghosh", "Kulkarni", "Saxena",
  ];
  const employeeUsers = new Map<string, typeof adminUser[]>();
  sampleDepartments.forEach((client) => employeeUsers.set(client.code, []));

  for (let clientIndex = 0; clientIndex < sampleDepartments.length; clientIndex += 1) {
    const client = sampleDepartments[clientIndex];
    const department = departmentByCode.get(client.code);
    if (!department) continue;
    for (let employeeIndex = 0; employeeIndex < 9; employeeIndex += 1) {
      const firstName = firstNames[(clientIndex * 9 + employeeIndex) % firstNames.length];
      const lastName = lastNames[(clientIndex * 3 + employeeIndex) % lastNames.length];
      const fullName = `${firstName} ${lastName}`;
      const emailName = `${firstName}.${lastName}.${client.code.toLowerCase()}${employeeIndex + 1}`.toLowerCase();
      const employee = await userModel.findOneAndUpdate(
        { email: `${emailName}@example.com` },
        {
          $set: {
            fullName,
            email: `${emailName}@example.com`,
            passwordHash: demoPasswordHash,
            role: UserRole.EMPLOYEE,
            roles: [UserRole.EMPLOYEE],
            departmentId: department._id,
            status: RecordStatus.ACTIVE,
            deletedAt: null,
          },
        },
        { upsert: true, new: true, runValidators: true },
      );
      employeeUsers.get(client.code)?.push(employee);
    }
  }

  const projectModel = mongoose.model(Project.name, ProjectSchema);
  const projectTracks = [
    "Platform Modernization",
    "Cloud Migration",
    "Data & Analytics",
    "Application Integration",
    "Cybersecurity Assessment",
    "Digital Experience",
  ];
  const projectStatuses = ["Planning", "Active", "Active", "On Hold", "Completed", "Active"] as const;
  for (let clientIndex = 0; clientIndex < sampleDepartments.length; clientIndex += 1) {
    const client = sampleDepartments[clientIndex];
    const managedDepartment = departmentByCode.get(client.code);
    const owner = managerUsers.get(client.code) ?? managerUser;
    if (!managedDepartment) continue;
    for (let projectIndex = 0; projectIndex < 6; projectIndex += 1) {
      const name = `${client.name} ${projectTracks[(projectIndex + clientIndex) % projectTracks.length]}`;
      const status = projectStatuses[(projectIndex + clientIndex) % projectStatuses.length];
      const memberCount = 5 + ((projectIndex + clientIndex) % 5);
      const clientEmployees = employeeUsers.get(client.code) ?? [];
      const members = clientEmployees.slice(
        (projectIndex * 2) % clientEmployees.length,
        ((projectIndex * 2) % clientEmployees.length) + memberCount,
      );
      const selectedMembers = members.length === memberCount
        ? members
        : [...members, ...clientEmployees.slice(0, memberCount - members.length)];
      const startDate = new Date();
      startDate.setUTCDate(startDate.getUTCDate() - (10 + ((clientIndex + projectIndex) * 7) % 180));
      const targetDate = new Date(startDate);
      targetDate.setUTCDate(targetDate.getUTCDate() + 45 + ((clientIndex * 9 + projectIndex * 13) % 180));
      await projectModel.findOneAndUpdate(
        { name, departmentId: managedDepartment._id },
        {
          $set: {
            status,
            startDate,
            targetDate,
            ownerId: owner._id,
            memberIds: selectedMembers.map((employee) => employee._id),
            deletedAt: null,
          },
          $setOnInsert: {
            name,
            description: `Technical engagement for ${client.name} covering ${projectTracks[(projectIndex + clientIndex) % projectTracks.length].toLowerCase()} capabilities.`,
            departmentId: managedDepartment._id,
          },
        },
        { upsert: true, new: true, runValidators: true },
      );
    }
  }

  const clientDepartmentIds = [...departmentByCode.values()].map(
    (item) => item._id,
  );
  await departmentModel.updateMany(
    {
      _id: { $nin: clientDepartmentIds },
    },
    {
      $set: {
        status: RecordStatus.INACTIVE,
        deletedAt: new Date(),
      },
    },
  );
  await projectModel.updateMany(
    {
      departmentId: { $nin: clientDepartmentIds },
      deletedAt: null,
    },
    {
      $set: {
        status: ProjectStatus.CANCELLED,
        deletedAt: new Date(),
      },
    },
  );

  console.info(
    "Seed completed: 20 client delivery councils, 20 managers, 180 employees, and 120 technical projects.",
  );
}

seed()
  .catch((error: unknown) => {
    console.error(
      "Seed failed:",
      error instanceof Error ? error.message : "Unexpected error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

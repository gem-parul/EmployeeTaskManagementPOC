import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import {
  AuthSession,
  PasswordReset,
  RecordStatus,
  User,
  UserDocument,
} from "./schemas";

@Injectable()
export class AuthRepository {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(AuthSession.name)
    private readonly sessions: Model<AuthSession>,
    @InjectModel(PasswordReset.name)
    private readonly passwordResets: Model<PasswordReset>,
  ) {}

  createUser(
    input: Pick<
      User,
      "fullName" | "email" | "passwordHash" | "role" | "roles" | "status"
    >,
  ) {
    return this.users.create(input);
  }

  findActiveUserByEmail(email: string, includePassword = false) {
    const query = this.users.findOne({
      email,
      status: RecordStatus.ACTIVE,
      deletedAt: null,
    });
    if (includePassword) query.select("+passwordHash");
    return query.exec();
  }

  findActiveUserById(userId: Types.ObjectId, includePassword = false) {
    const query = this.users.findOne({
      _id: userId,
      status: RecordStatus.ACTIVE,
      deletedAt: null,
    });
    if (includePassword) query.select("+passwordHash");
    return query.exec();
  }

  createSession(userId: Types.ObjectId, tokenHash: string, expiresAt: Date) {
    return this.sessions.create({ userId, tokenHash, expiresAt });
  }

  consumeSession(tokenHash: string, now: Date) {
    return this.sessions
      .findOneAndDelete({ tokenHash, expiresAt: { $gt: now } })
      .select("+tokenHash")
      .exec();
  }

  revokeSession(tokenHash: string) {
    return this.sessions.deleteOne({ tokenHash }).exec();
  }

  revokeUserSessions(userId: Types.ObjectId) {
    return this.sessions.deleteMany({ userId }).exec();
  }

  deleteResetTokens(userId: Types.ObjectId) {
    return this.passwordResets.deleteMany({ userId }).exec();
  }

  createPasswordReset(
    userId: Types.ObjectId,
    tokenHash: string,
    expiresAt: Date,
  ) {
    return this.passwordResets.create({ userId, tokenHash, expiresAt });
  }

  deletePasswordReset(tokenHash: string) {
    return this.passwordResets.deleteOne({ tokenHash }).exec();
  }

  consumePasswordReset(tokenHash: string, now: Date) {
    return this.passwordResets
      .findOneAndDelete({ tokenHash, expiresAt: { $gt: now } })
      .select("+tokenHash")
      .exec();
  }

  async changePassword(
    user: UserDocument,
    passwordHash: string,
  ): Promise<void> {
    user.passwordHash = passwordHash;
    user.authVersion += 1;
    await user.save();
  }
}

import { Schema, model } from "mongoose";

export interface IUser {
  email: string;
  passwordHash?: string;
  emailVerified: boolean;
  verificationTokenHash?: string | undefined;
  verificationTokenExpiresAt?: Date | undefined;
  createdAt: Date;
}

const UNVERIFIED_ACCOUNT_GRACE_SECONDS = 24 * 60 * 60;

const userSchema = new Schema<IUser>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: false },
  emailVerified: { type: Boolean, default: false },
  verificationTokenHash: { type: String },
  verificationTokenExpiresAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

userSchema.index({ verificationTokenHash: 1 }, { sparse: true });
userSchema.index(
  { verificationTokenExpiresAt: 1 },
  {
    expireAfterSeconds: UNVERIFIED_ACCOUNT_GRACE_SECONDS,
    partialFilterExpression: { emailVerified: false },
  },
);

export const UserModel = model<IUser>("User", userSchema);

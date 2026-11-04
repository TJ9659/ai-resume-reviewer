import { Schema, model, Document } from "mongoose";

export interface IUser extends Document {
  email: string;
  passwordHash?: string;
  emailVerified: boolean;
  verificationTokenHash?: string | undefined;
  verificationTokenExpiresAt?: Date | undefined;
  createdAt: Date;
}

const userSchema = new Schema<IUser>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: false },
  emailVerified: { type: Boolean, default: false },
  verificationTokenHash: { type: String },
  verificationTokenExpiresAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

export const UserModel = model<IUser>("User", userSchema);

import { Resend } from "resend";
import { env } from "../config/env";

const resend = env.isProduction && env.resendApiKey ? new Resend(env.resendApiKey) : null;

export const sendVerificationEmail = async (email: string, link: string) => {
  if (!resend) {
    console.log(`[dev] Verification link for ${email}: ${link}`);
    return;
  }

  const { error } = await resend.emails.send({
    from: env.emailFrom,
    to: email,
    subject: "Confirm your ResuMetric email",
    text: `Welcome to ResuMetric.\n\nConfirm your email by opening this link within 24 hours:\n${link}\n\nIf you didn't sign up, you can ignore this email.`,
    html: `<p>Welcome to ResuMetric.</p><p><a href="${link}">Confirm your email</a> within 24 hours.</p><p>If you didn't sign up, you can ignore this email.</p>`,
  });

  if (error) throw new Error(`Resend failed: ${error.name}`);
};

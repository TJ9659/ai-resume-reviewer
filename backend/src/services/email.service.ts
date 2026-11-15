import { Resend } from "resend";
import { env } from "../config/env";

const resend = env.isProduction && env.resendApiKey ? new Resend(env.resendApiKey) : null;

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const verificationHtml = (link: string) => `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#000000;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:${FONT};">
            <tr>
              <td style="padding-bottom:40px;font-size:20px;font-weight:700;color:#ffffff;">ResuMetric</td>
            </tr>
            <tr>
              <td style="font-size:32px;line-height:1.2;font-weight:500;letter-spacing:-0.5px;color:#ffffff;">Confirm your email.</td>
            </tr>
            <tr>
              <td style="padding-top:16px;font-size:16px;line-height:1.6;color:#9ca3af;">
                Welcome to ResuMetric. Confirm your email to finish creating your account. This link works for 24 hours.
              </td>
            </tr>
            <tr>
              <td style="padding-top:32px;">
                <a href="${link}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#ffffff;color:#000000;font-size:16px;font-weight:500;text-decoration:none;">Confirm email</a>
              </td>
            </tr>
            <tr>
              <td style="padding-top:32px;font-size:13px;line-height:1.6;color:#6b7280;">
                If the button doesn't work, copy this link into your browser:<br>
                <a href="${link}" style="color:#d1d5db;word-break:break-all;">${link}</a>
              </td>
            </tr>
            <tr>
              <td style="padding-top:40px;">
                <div style="padding-top:16px;border-top:1px solid #1f2937;font-size:13px;line-height:1.6;color:#6b7280;">
                  If you didn't sign up for ResuMetric, you can ignore this email.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

const verificationEmail = (link: string) => ({
  subject: "Confirm your ResuMetric email",
  text: `Welcome to ResuMetric.\n\nConfirm your email by opening this link within 24 hours:\n${link}\n\nIf you didn't sign up, you can ignore this email.`,
  html: verificationHtml(link),
});

const sendToMailpit = async (url: string, to: string, email: ReturnType<typeof verificationEmail>) => {
  const response = await fetch(`${url}/api/v1/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Email: "no-reply@resumetric.local", Name: "ResuMetric" },
      To: [{ Email: to }],
      Subject: email.subject,
      Text: email.text,
      HTML: email.html,
    }),
  });
  if (!response.ok) throw new Error(`Mailpit failed: ${response.status}`);
};

export const sendVerificationEmail = async (to: string, link: string) => {
  const email = verificationEmail(link);

  if (resend) {
    const { error } = await resend.emails.send({ from: env.emailFrom, to, ...email });
    if (error) throw new Error(`Resend failed: ${error.name}`);
    return;
  }

  if (env.mailpitUrl) {
    await sendToMailpit(env.mailpitUrl, to, email);
    return;
  }

  console.log(`[dev] Verification link for ${to}: ${link}`);
};

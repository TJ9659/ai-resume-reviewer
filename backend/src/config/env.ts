import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";

const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it to backend/.env or the host's environment variables.`);
  return value;
};

const readJwtSecret = () => {
  const secret = required("JWT_SECRET");
  if (secret.length < 32) {
    if (isProduction) throw new Error("JWT_SECRET must be at least 32 characters in production.");
    console.warn("JWT_SECRET is shorter than 32 characters. Use a longer one before deploying.");
  }
  return secret;
};

const readTrustProxy = () => {
  const hops = Number(process.env.TRUST_PROXY ?? 0);
  if (!Number.isInteger(hops) || hops < 0) throw new Error("TRUST_PROXY must be a whole number of proxy hops, like 1.");
  return hops;
};

const readClientUrls = () => {
  const urls: string[] = [];
  for (const url of (process.env.CLIENT_URL ?? "http://localhost:4200").split(",")) {
    if (url.trim()) urls.push(url.trim().replace(/\/$/, ""));
  }
  return urls;
};

const resendApiKey = process.env.RESEND_API_KEY?.trim() || undefined;
if (isProduction && !resendApiKey) {
  throw new Error("RESEND_API_KEY is not set. Verification emails can't be sent in production without it.");
}

const clientUrls = readClientUrls();

export const env = {
  isProduction,
  port: Number(process.env.PORT ?? 5001),
  mongoUri: required("MONGO_URI"),
  geminiApiKey: required("GEMINI_API_KEY"),
  jwtSecret: readJwtSecret(),
  clientUrls,
  appUrl: clientUrls[0],
  trustProxy: readTrustProxy(),
  resendApiKey,
  emailFrom: process.env.EMAIL_FROM?.trim() || "ResuMetric <onboarding@resend.dev>",
  mailpitUrl: process.env.MAILPIT_URL?.trim().replace(/\/+$/, "") || undefined,
};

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

const optional = (name: string) => process.env[name]?.trim() || undefined;

const readSmtp = () => {
  const port = Number(process.env.SMTP_PORT?.trim() || 587);
  if (!Number.isInteger(port) || port <= 0) throw new Error("SMTP_PORT must be a port number, like 465.");

  const smtp = { host: optional("SMTP_HOST"), port, user: optional("SMTP_USER"), pass: optional("SMTP_PASS") };
  if (isProduction) {
    for (const name of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"]) {
      if (!optional(name)) throw new Error(`${name} is not set. Verification emails can't be sent in production without it.`);
    }
  }
  return smtp;
};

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
  smtp: readSmtp(),
  emailFrom: optional("EMAIL_FROM") ?? "ResuMetric <no-reply@resumetric.local>",
};

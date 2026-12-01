// Comma-separated origins allowed to call the API from a browser,
// e.g. "http://localhost:5173,http://13.233.10.20". "*" allows any origin.
// Localhost origins are allowed too unless CORS_ALLOW_LOCALHOST=false, which
// is the default when NODE_ENV=production.
const corsOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Any localhost port, for local development
const localhostRegex = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const allowLocalhost =
  (process.env.CORS_ALLOW_LOCALHOST ?? (process.env.NODE_ENV === "production" ? "false" : "true")) ===
  "true";

const allowedOrigins = new Set(corsOrigins);

export const allowAllOrigins = allowedOrigins.has("*");

export const isAllowedOrigin = (origin: string) =>
  allowAllOrigins ||
  allowedOrigins.has(origin) ||
  (allowLocalhost && localhostRegex.test(origin));

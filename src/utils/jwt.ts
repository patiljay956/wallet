import jwt, { type SignOptions } from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

// Fail at startup instead of on the first login.
if (!JWT_SECRET || (process.env.NODE_ENV === "production" && (
  Buffer.byteLength(JWT_SECRET, "utf8") < 32 ||
  JWT_SECRET === "change-me-to-a-long-random-string"
))) {
  throw new Error("Set JWT_SECRET to a random secret of at least 32 bytes in production");
}

// Access tokens are short-lived; the refresh-token cookie gets a new one.
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN ??
  "15m") as SignOptions["expiresIn"];

export type TokenPayload = { sub: string; iat: number; exp: number; issuedAtMs?: number };

export const signToken = (userId: string) =>
  jwt.sign({ sub: userId, issuedAtMs: Date.now() }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: JWT_EXPIRES_IN,
  });

// Throws if the token is invalid or expired.
export const verifyToken = (token: string): TokenPayload => {
  const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
  if (
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number" ||
    (payload.issuedAtMs !== undefined && !Number.isSafeInteger(payload.issuedAtMs))
  ) {
    throw new Error("Invalid access token claims");
  }
  return payload as TokenPayload;
};

// What login and refresh send back: the token and when it expires.
export const accessTokenResponse = (userId: string) => {
  const token = signToken(userId);
  const { exp } = jwt.decode(token) as TokenPayload;

  return { token, tokenExpiresAt: new Date(exp * 1000).toISOString() };
};

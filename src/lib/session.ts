import crypto from "node:crypto";
import { getRequiredEnv } from "./env";

const COOKIE_NAME = "medical_expense_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

type SessionPayload = {
  username: string;
  exp: number;
};

function getSigningKey(): Buffer {
  const explicitSecret = process.env.SESSION_SECRET;

  if (explicitSecret) {
    return Buffer.from(explicitSecret, "utf8");
  }

  // Without SESSION_SECRET the key is derived from the credentials, so changing
  // the configured password also invalidates every issued cookie.
  return crypto
    .createHash("sha256")
    .update(`${getRequiredEnv("APP_USERNAME")}:${getRequiredEnv("APP_PASSWORD")}`)
    .digest();
}

function sign(value: string): string {
  return crypto.createHmac("sha256", getSigningKey()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");

  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufferA, bufferB);
}

export function verifyCredentials(username: string, password: string): boolean {
  const expectedUsername = getRequiredEnv("APP_USERNAME");
  const expectedPassword = getRequiredEnv("APP_PASSWORD");

  // Both comparisons always run so a wrong username and a wrong password cost
  // the same amount of time.
  const usernameMatches = safeEqual(username, expectedUsername);
  const passwordMatches = safeEqual(password, expectedPassword);

  return usernameMatches && passwordMatches;
}

export function verifyWebhookSecret(request: Request): boolean {
  const provided = request.headers.get("x-webhook-secret");

  if (!provided) {
    return false;
  }

  return safeEqual(provided, getRequiredEnv("WEBHOOK_SECRET"));
}

export function createSessionToken(username: string): string {
  const payload: SessionPayload = {
    username,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");

  return `${encoded}.${sign(encoded)}`;
}

export function readSessionToken(token: string | undefined): SessionPayload | null {
  if (!token) {
    return null;
  }

  const [encoded, signature] = token.split(".");

  if (!encoded || !signature || !safeEqual(signature, sign(encoded))) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;

    if (typeof payload.username !== "string" || typeof payload.exp !== "number") {
      return null;
    }

    if (payload.exp * 1000 < Date.now()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function readSessionCookie(request: Request): SessionPayload | null {
  const header = request.headers.get("cookie");

  if (!header) {
    return null;
  }

  const token = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);

  return readSessionToken(token ? decodeURIComponent(token) : undefined);
}

export function sessionCookie(token: string, request: Request): string {
  return serializeCookie(token, SESSION_TTL_SECONDS, isHttps(request));
}

export function clearedSessionCookie(request: Request): string {
  return serializeCookie("", 0, isHttps(request));
}

// Marking the cookie Secure over plain HTTP would make it unusable, so it is
// only added when the request itself arrived over HTTPS.
function isHttps(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");

  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim() === "https";
  }

  return new URL(request.url).protocol === "https:";
}

function serializeCookie(value: string, maxAge: number, secure: boolean): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (secure) {
    parts.push("Secure");
  }

  return parts.join("; ");
}

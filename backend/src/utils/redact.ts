// Keys whose values never reach the logs (matched anywhere in the key, any case).
const SENSITIVE_KEY = /password|token|secret|authorization|cookie|otp|api[-_]?key/i;
const MAX_STRING = 500;
const MAX_ITEMS = 50;

// Copy of a request body or query with secrets masked and long values cut,
// safe to write to a log.
export const redact = (value: unknown, depth = 0): unknown => {
  if (depth > 6) return "[nested]";
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((item) => redact(item, depth + 1));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SENSITIVE_KEY.test(key) ? "[REDACTED]" : redact(item, depth + 1),
      ])
    );
  }
  if (typeof value === "string" && value.length > MAX_STRING) {
    return `${value.slice(0, MAX_STRING)}… (${value.length} chars)`;
  }
  return value;
};

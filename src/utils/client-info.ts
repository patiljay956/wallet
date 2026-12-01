import Bowser from "bowser";
import type { Request } from "express";

// Browser, operating system and device from the User-Agent header, plus the
// client IP. With `trust proxy` set, req.ip is the visitor's address as
// reported by nginx, not a value the client can fake.
export const getClientInfo = (req: Request) => {
  const userAgent = req.get("user-agent") ?? "";
  const parsed = userAgent ? Bowser.parse(userAgent) : undefined;

  return {
    ip: req.ip ?? null,
    ipChain: req.ips.length > 0 ? req.ips : undefined,
    userAgent: userAgent || null,
    browser: parsed?.browser.name
      ? { name: parsed.browser.name, version: parsed.browser.version ?? null }
      : null,
    os: parsed?.os.name ? { name: parsed.os.name, version: parsed.os.version ?? null } : null,
    // desktop, mobile, tablet, tv or bot; "unknown" for API clients such as curl
    device: {
      type: parsed?.platform.type ?? "unknown",
      vendor: parsed?.platform.vendor ?? null,
      model: parsed?.platform.model ?? null,
    },
  };
};

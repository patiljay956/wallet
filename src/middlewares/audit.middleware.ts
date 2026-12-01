import type { RequestHandler } from "express";
import { auditChanges, recordAudit } from "../utils/audit.js";

// /api/admin/<segment> → audit entity name
const ENTITIES: Record<string, string> = {
  products: "product",
  blogs: "blog",
  "blog-categories": "blog_category",
  "blog-authors": "blog_author",
  pages: "page",
  users: "user",
  uploads: "upload",
  "contact-info": "contact_info",
  "contact-categories": "contact_category",
  "contact-submissions": "contact_submission",
  redirects: "redirect",
  "sitemap-entries": "sitemap_entry",
};

type ResponseData = Record<string, unknown> | null | undefined;

const label = (data: ResponseData) => {
  const value =
    data?.productName ?? data?.title ?? data?.name ?? data?.pageName ?? data?.username ?? data?.key ?? data?.path ?? data?.fromPath;
  return typeof value === "string" ? value : null;
};

// Works out entity, id and action from the admin URL, e.g.
// PATCH /api/admin/pages/:pageId/sections/order → reorder page_section of page :pageId.
const describe = (method: string, path: string, data: ResponseData) => {
  const [segment, id, sub, subId, extra] = path.replace(/^\/api\/admin\/?/, "").split("/");
  const responseId = (data?.productId ?? data?.id) as string | undefined;

  if (segment === "pages" && sub === "sections") {
    const action = subId === "order" ? "reorder" : actionFor(method, extra);
    return {
      entity: "page_section",
      entityId: subId === "order" ? id : (subId ?? responseId),
      action,
    };
  }

  // POST /uploads, POST /uploads/editor, DELETE /uploads/editor/:name
  if (segment === "uploads") {
    return {
      entity: "upload",
      entityId: sub ?? null,
      action: method === "DELETE" ? "delete" : "upload",
    };
  }

  const entity = ENTITIES[segment ?? ""] ?? segment ?? "unknown";

  // PATCH /contact-categories/order
  if (id === "order") return { entity, entityId: null, action: "reorder" };

  return {
    entity,
    entityId: id ?? responseId ?? null,
    action: actionFor(method, sub),
  };
};

const actionFor = (method: string, suffix?: string) => {
  if (suffix === "status") return "status";
  if (suffix === "unlock") return "unlock";
  return method === "POST" ? "create" : method === "DELETE" ? "delete" : "update";
};

// Mounted on /api/admin after requireAuth: records every successful write.
export const auditTrail: RequestHandler = (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();

  let data: ResponseData;
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    data = (body as { data?: ResponseData } | undefined)?.data;
    return json(body);
  };

  res.on("finish", () => {
    if (res.statusCode >= 400) return;

    const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
    recordAudit(req, res, {
      ...describe(req.method, path, data),
      entityLabel: label(Array.isArray(data) ? undefined : data),
      changes: auditChanges(req),
    });
  });

  next();
};

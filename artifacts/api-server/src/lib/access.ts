import { AsyncLocalStorage } from "node:async_hooks";
import { eq, and, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
export const roles = [
  "viewer",
  "analyst",
  "reviewer",
  "approver",
  "admin",
] as const;
export type Role = (typeof roles)[number];
export type Principal = {
  firm: string;
  actor: string;
  role: Role;
  email: string;
};
export const scope = new AsyncLocalStorage<Principal>();
export function principal() {
  const p = scope.getStore();
  if (!p) throw Error("Portfolio access context required");
  return p;
}
export function inFirm(table: { firm: PgColumn }, filter?: SQL) {
  return and(eq(table.firm, principal().firm), filter);
}
export function owned<T extends object>(rows: T[]): (T & { firm: string })[];
export function owned<T extends object>(rows: T): T & { firm: string };
export function owned(rows: object | object[]) {
  const stamp = (r: object) => ({ ...r, firm: principal().firm });
  return Array.isArray(rows) ? rows.map(stamp) : stamp(rows);
}
export function permits(
  role: Role,
  method: string,
  path: string,
  body?: Record<string, unknown>,
) {
  const read = method === "GET" || method === "HEAD";
  if (role === "viewer")
    return read && ["/deals", "/portfolio/summary","/portfolio/benchmarks"].includes(path);
  if (read) return true;
  if (method === "POST" && /^\/committee\/[^/]+$/.test(path))
    return ["analyst", "reviewer", "approver"].includes(role);
  if (
    method === "POST" &&
    (/^\/portfolio\/(stress|risk)$/.test(path) ||
      path === "/deals/compare" ||
      /^\/deals\/[^/]+\/(underwrite|terms)$/.test(path))
  )
    return true;
  if (method === "PATCH" && body?.stage === "closed")
    return role === "approver";
  if (
    path.startsWith("/buy-boxes") ||
    path === "/learning/policies" ||
    (method === "DELETE" && /^\/deals\/[^/]+$/.test(path))
  )
    return role === "admin";
  return role === "analyst" || role === "admin";
}

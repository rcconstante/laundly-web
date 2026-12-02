import type { WorkspaceRole } from "./domain/workspace";

export type WebRole = WorkspaceRole | "admin";

export const roleLabels: Record<WebRole, string> = {
  owner: "Owner", client: "Customer", rider: "Rider", staff: "Staff", attendant: "Attendant", admin: "Platform admin",
};

export const roleNav: Record<WebRole, readonly string[]> = {
  owner: ["home", "orders", "machines", "reports", "more", "bookings", "customers", "pricing", "team", "inventory", "finance", "inbox", "settings", "billing", "profile"],
  client: ["home", "orders", "book", "inbox", "profile", "shops"],
  rider: ["home", "tasks", "map", "cash", "profile", "shops"],
  staff: ["home", "orders", "scan", "machines", "more", "customers", "finance", "inbox", "profile", "shops"],
  attendant: ["tasks", "machines", "scan", "history", "profile", "shops"],
  admin: ["home", "businesses", "team", "billing", "support", "audit", "settings"],
};

export function titleFor(section: string) {
  return ({ home: "Dashboard", book: "Book laundry", more: "More tools", scan: "Claim lookup", inbox: "Inbox", audit: "Audit log" } as Record<string, string>)[section] ??
    section.charAt(0).toUpperCase() + section.slice(1);
}

export const route = (role: WebRole, section = roleNav[role][0]) => "/workspace/" + role + "/" + section;
export const isWebRole = (role: string): role is WebRole => Object.hasOwn(roleLabels, role);

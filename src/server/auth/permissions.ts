import type { Role } from "./session";

/** Central authorization matrix. Every admin page/action checks it server-side. */
export type Permission =
  | "appointments:manage_all" // view/act on every appointment
  | "appointments:own" // view/act on own appointments only
  | "patients:view" // patient list, profiles, contact details
  | "patients:write"
  | "staff:manage"
  | "settings:manage"
  | "audit:view";

const matrix: Record<Role, Permission[]> = {
  super_admin: ["appointments:manage_all", "patients:view", "patients:write", "staff:manage", "settings:manage", "audit:view"],
  clinic_admin: ["appointments:manage_all", "patients:view", "patients:write", "staff:manage", "settings:manage", "audit:view"],
  receptionist: ["appointments:manage_all", "patients:view", "patients:write"],
  dentist: ["appointments:own"],
};

export const can = (role: Role, p: Permission) => matrix[role].includes(p);
export const canAssignRole = (actor: Role, target: Role) => actor === "super_admin" || target !== "super_admin";
export const ROLES: Role[] = ["super_admin", "clinic_admin", "receptionist", "dentist"];
export const roleLabel = (r: Role) => r.replace("_", " ");

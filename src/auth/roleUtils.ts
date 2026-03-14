import type { Role } from "../types/domain";

export const allRoles: Role[] = ["ADMIN", "RECEPTION", "DOCTOR", "CASHIER"];

export const roleLabels: Record<Role, string> = {
  ADMIN: "Admin",
  RECEPTION: "Reception",
  DOCTOR: "Doctor",
  CASHIER: "Cashier",
};

export interface RouteAccessRule {
  path: string;
  label: string;
  roles: Role[];
}

export const routeAccessRules: RouteAccessRule[] = [
  { path: "/", label: "Overview", roles: allRoles },
  { path: "/reception/patients", label: "Patient Registry", roles: ["ADMIN", "RECEPTION"] },
  {
    path: "/ops/frontdesk-billing",
    label: "Front Desk & Billing",
    roles: ["ADMIN", "RECEPTION", "CASHIER"],
  },
  { path: "/reception/queue", label: "Queue Redirect", roles: ["ADMIN", "RECEPTION", "CASHIER"] },
  { path: "/doctor/clinical", label: "Clinical Workbench", roles: ["ADMIN", "DOCTOR"] },
  { path: "/cashier/billing", label: "Cashier Desk", roles: ["ADMIN", "CASHIER"] },
  { path: "/admin/settings", label: "System Settings", roles: ["ADMIN"] },
  { path: "/admin/audit", label: "Audit Trail", roles: ["ADMIN"] },
  { path: "/unauthorized", label: "Unauthorized", roles: allRoles },
];

export const canAccessPath = (role: Role, path: string): boolean => {
  const normalizedPath = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;

  if (normalizedPath === "/login") {
    return true;
  }

  return routeAccessRules.some((rule) => {
    const isDirectMatch = rule.path === normalizedPath;
    const isSubPathMatch =
      rule.path !== "/" && normalizedPath.startsWith(`${rule.path}/`);
    return (isDirectMatch || isSubPathMatch) && rule.roles.includes(role);
  });
};

import type { ReactNode } from "react";
import { Navigate, Outlet } from "react-router-dom";
import type { Role } from "../types/domain";
import { useAuth } from "./AuthContext";

interface RequireRoleProps {
  allowedRoles: Role[];
  children?: ReactNode;
}

export function RequireRole({ allowedRoles, children }: RequireRoleProps) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}


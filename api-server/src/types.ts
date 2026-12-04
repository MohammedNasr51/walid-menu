import type { Request } from "express";
import type { PermissionsMap } from "./permissions.ts";

export type AuthenticatedUser = {
  _id: string;
  tenantId: string;
  name?: string;
  email?: string;
  role?: string;
  customRoleId?: string | null;
  customRoleName?: string;
  permissions?: PermissionsMap;
  isSuperAdmin?: boolean;
  active?: boolean;
  mustChangePassword?: boolean;
  tokenVersion?: number;
};

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

import type { Request } from "express";

export type AuthenticatedUser = {
  _id: string;
  tenantId: string;
  name?: string;
  email?: string;
  role?: string;
  active?: boolean;
  mustChangePassword?: boolean;
  tokenVersion?: number;
};

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

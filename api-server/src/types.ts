import type { Request } from "express";

export type AuthenticatedUser = {
  _id: string;
  tenantId: string;
  name?: string;
  email?: string;
  role?: string;
};

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

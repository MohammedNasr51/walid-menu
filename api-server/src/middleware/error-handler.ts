import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../config.ts";

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  console.error(error);
  if (error instanceof ZodError) {
    response.status(400).json({ message: "Validation failed", issues: error.issues });
    return;
  }

  response.status(error.status || 500).json({
    message: env.isProduction ? "Something went wrong" : error.message,
  });
};

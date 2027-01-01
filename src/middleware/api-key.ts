import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";

export function requireApiKey(req: Request, res: Response, next: NextFunction) {
  const headerKey = req.header("x-api-key")?.trim();
  if (!headerKey || headerKey !== config.clientApiKey) {
    res.status(401).json({
      status: "error",
      code: "UNAUTHORIZED",
      message: "A valid x-api-key header is required.",
    });
    return;
  }
  next();
}

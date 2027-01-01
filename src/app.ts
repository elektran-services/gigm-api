import express from "express";
import { HttpError } from "./lib/http-error.js";
import { requireApiKey } from "./middleware/api-key.js";
import { getMileageReport } from "./services/mileage.js";
import { getStopIdleReport } from "./services/stop-idle.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/mileage", requireApiKey, async (req, res, next) => {
    try {
      res.json(await getMileageReport(req.query));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/stop-idle", requireApiKey, async (req, res, next) => {
    try {
      res.json(await getStopIdleReport(req.query));
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({
        status: "error",
        code: error.code,
        message: error.message,
      });
      return;
    }

    console.error(error);
    res.status(500).json({
      status: "error",
      code: "INTERNAL_ERROR",
      message: "The report could not be completed.",
    });
  });

  return app;
}

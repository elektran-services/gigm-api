import { config } from "../config.js";
import { HttpError } from "./http-error.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: config.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseDateParam(value: unknown, fallback?: string): string {
  if (value == null || value === "") {
    if (fallback) {
      return fallback;
    }
    throw new HttpError(400, "date is required and must use YYYY-MM-DD.", "INVALID_DATE");
  }
  const text = String(value).trim();
  if (!DATE_PATTERN.test(text)) {
    throw new HttpError(400, "date must use YYYY-MM-DD.", "INVALID_DATE");
  }
  const [year, month, day] = text.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new HttpError(400, "date must be a real calendar day.", "INVALID_DATE");
  }
  return text;
}

export function parseImeiParam(value: unknown): string | null {
  if (value == null || value === "") {
    return null;
  }
  const imei = String(value).trim();
  if (!/^\d{8,20}$/.test(imei)) {
    throw new HttpError(400, "imei must be a numeric device identifier.", "INVALID_IMEI");
  }
  return imei;
}

export function dayWindow(date: string): {
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
} {
  return {
    fromDate: date,
    fromTime: "00:00:00",
    toDate: date,
    toTime: "23:59:59",
  };
}

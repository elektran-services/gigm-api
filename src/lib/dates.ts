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

export function timezoneOffsetHours(timeZone = config.timezone, at = new Date()): number {
  const stamp = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    hour: "2-digit",
  }).formatToParts(at);
  const label = stamp.find((part) => part.type === "timeZoneName")?.value ?? "GMT+1";
  const match = label.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/i);
  if (!match) {
    return 1;
  }
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? 0);
  return sign * (hours + minutes / 60);
}

export function platformTimeToIso(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const text = value.trim();
  const offset = formatOffset(timezoneOffsetHours());
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (ymd) {
    return toIso(`${ymd[1]}-${ymd[2]}-${ymd[3]}T${ymd[4]}:${ymd[5]}:${ymd[6]}${offset}`);
  }
  const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  if (dmy) {
    return toIso(`${dmy[3]}-${dmy[2]}-${dmy[1]}T${dmy[4]}:${dmy[5]}:${dmy[6]}${offset}`);
  }
  return toIso(text);
}

function formatOffset(hours: number): string {
  const sign = hours < 0 ? "-" : "+";
  const absolute = Math.abs(hours);
  const whole = Math.floor(absolute);
  const minutes = Math.round((absolute - whole) * 60);
  return `${sign}${String(whole).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function toIso(value: string): string | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

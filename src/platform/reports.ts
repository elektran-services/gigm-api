import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { asArray, asNumber, asRecord, asString, chunk, parseDistanceKm, parseDurationSeconds, parseMapPoint, parseSpeedKph, stripHtml, totalValue } from "../lib/parse.js";
import { fetchGeneratedReport, platformRequest } from "./client.js";
import type { DailyTotals, PlatformDevice, StopEvent } from "./types.js";
import { findDeviceByName } from "./devices.js";

const dailyTotalsCache = new Map<string, { expiresAt: number; totals: Map<number, DailyTotals> }>();

const GENERAL_REPORT = 1;
const STOPS_REPORT = 40;

export async function loadDailyTotals(
  devices: PlatformDevice[],
  date: string,
): Promise<Map<number, DailyTotals>> {
  const cacheKey = `${date}:${devices.map((device) => device.id).join(",")}`;
  const cached = dailyTotalsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.totals;
  }

  const totals = new Map<number, DailyTotals>();
  for (const batch of chunk(devices, config.reportBatchSize)) {
    const report = await generateReport(GENERAL_REPORT, batch.map((device) => device.id), date);
    const unused = [...batch];
    for (const item of asArray(asRecord(report).items)) {
      const mapped = mapDailyTotals(item);
      const device = takeMatchingDevice(unused, item);
      if (device && mapped) {
        totals.set(device.id, mapped);
      }
    }
  }

  dailyTotalsCache.set(cacheKey, { totals, expiresAt: Date.now() + 10 * 60 * 1000 });
  return totals;
}

export async function loadStopEvents(
  devices: PlatformDevice[],
  date: string,
): Promise<Map<number, StopEvent[]>> {
  const events = new Map<number, StopEvent[]>();
  for (const batch of chunk(devices, Math.min(config.reportBatchSize, 10))) {
    const report = await generateReport(STOPS_REPORT, batch.map((device) => device.id), date);
    const unused = [...batch];
    for (const item of asArray(asRecord(report).items)) {
      const device = takeMatchingDevice(unused, item);
      if (!device) {
        continue;
      }
      events.set(device.id, mapStopRows(item));
    }
  }
  return events;
}

async function generateReport(type: number, deviceIds: number[], date: string): Promise<unknown> {
  const payload = await platformRequest<Record<string, unknown>>("/api/generate_report", {
    method: "POST",
    body: {
      title: "SafePRO client report",
      type: String(type),
      format: "json",
      devices: deviceIds,
      date_from: date,
      from_time: "00:00",
      date_to: date,
      to_time: "23:59",
      show_addresses: 1,
      stops: 180,
    },
    timeoutMs: config.platformTimeoutMs,
  });

  const url = asString(payload.url);
  if (!url) {
    throw new HttpError(502, "SafePRO platform did not return a report URL.", "REPORT_FAILED");
  }
  return fetchGeneratedReport(url);
}

function takeMatchingDevice(devices: PlatformDevice[], item: unknown): PlatformDevice | undefined {
  const meta = asRecord(asRecord(item).meta);
  const deviceName = asString(asRecord(meta["device.name"]).value) ?? asString(asRecord(asRecord(meta.device)["device.name"]).value);
  const named = findDeviceByName(devices, deviceName);
  const match = named ?? (devices.length === 1 ? devices[0] : undefined);
  if (!match) {
    return undefined;
  }
  const index = devices.findIndex((device) => device.id === match.id);
  if (index >= 0) {
    devices.splice(index, 1);
  }
  return match;
}

function mapDailyTotals(item: unknown): DailyTotals | null {
  const totals = asRecord(item).totals;
  if (!totals) {
    return null;
  }
  const stopDuration = asString(totalValue(totals, "stop_duration"));
  const idleDuration = asString(totalValue(totals, "engine_idle"));
  const moveDuration = asString(totalValue(totals, "drive_duration"));
  const engineWork = asString(totalValue(totals, "engine_work"));
  return {
    deviceName: "",
    distanceKm: parseDistanceKm(totalValue(totals, "distance") ?? totalValue(totals, "drive_distance")),
    moveDuration,
    moveDurationSec: parseDurationSeconds(moveDuration),
    stopDuration,
    stopDurationSec: parseDurationSeconds(stopDuration),
    stopCount: asNumber(totalValue(totals, "stop_count")),
    idleDuration,
    idleDurationSec: parseDurationSeconds(idleDuration),
    engineWork,
    engineWorkSec: parseDurationSeconds(engineWork),
    topSpeedKph: parseSpeedKph(totalValue(totals, "speed_max")),
    averageSpeedKph: parseSpeedKph(totalValue(totals, "speed_avg")),
    startAt: asString(totalValue(totals, "start")),
    endAt: asString(totalValue(totals, "end")),
  };
}

function mapStopRows(item: unknown): StopEvent[] {
  const rows = asArray(asRecord(asRecord(item).table).rows);
  return rows
    .map((row) => {
      const record = asRecord(row);
      if (asString(record.group_key) && asString(record.group_key) !== "stop") {
        return null;
      }
      const location = record.location;
      const point = parseMapPoint(location);
      const duration = asString(record.duration);
      const idleDuration = asString(record.engine_idle);
      return {
        startedAt: asString(record.start_at),
        endedAt: asString(record.end_at),
        duration,
        durationSec: parseDurationSeconds(duration),
        idleDuration,
        idleDurationSec: parseDurationSeconds(idleDuration),
        address: stripHtml(location),
        latitude: point.latitude,
        longitude: point.longitude,
        speedKmh: parseSpeedKph(record.speed_max) ?? parseSpeedKph(record.speed_avg),
        status: asString(record.status),
      } satisfies StopEvent;
    })
    .filter((event): event is StopEvent => event !== null);
}

import { HttpError } from "../lib/http-error.js";
import { asArray, asNumber, asRecord, asString, parseDistanceKm } from "../lib/parse.js";
import { platformRequest } from "./client.js";
import type { PlatformDevice } from "./types.js";

const DEVICE_CACHE_MS = 5 * 60 * 1000;

let cache: { expiresAt: number; devices: PlatformDevice[] } | null = null;

export async function listAccountDevices(force = false): Promise<PlatformDevice[]> {
  if (!force && cache && cache.expiresAt > Date.now()) {
    return cache.devices;
  }

  const devices: PlatformDevice[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const payload = await platformRequest<unknown>("/api/get_devices", {
      query: { page, limit: 100 },
    });
    const items = extractDeviceItems(payload);
    devices.push(...items.map(mapDevice).filter((device): device is PlatformDevice => device !== null));
    if (items.length < 100) {
      break;
    }
  }

  cache = { devices, expiresAt: Date.now() + DEVICE_CACHE_MS };
  return devices;
}

export async function getDeviceByImei(imei: string): Promise<PlatformDevice> {
  const devices = await listAccountDevices();
  const match = devices.find((device) => device.imei === imei);
  if (!match) {
    throw new HttpError(404, `No device found for IMEI ${imei} on this account.`, "DEVICE_NOT_FOUND");
  }
  return match;
}

export function findDeviceByName(devices: PlatformDevice[], name: string | null): PlatformDevice | undefined {
  if (!name) {
    return undefined;
  }
  const needle = name.trim().toLowerCase();
  return devices.find((device) => device.name.trim().toLowerCase() === needle);
}

function extractDeviceItems(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.flatMap((group) => asArray(asRecord(group).items).map(asRecord));
  }
  const root = asRecord(payload);
  if (Array.isArray(root.items)) {
    return root.items.flatMap((group) => {
      const record = asRecord(group);
      return Array.isArray(record.items) ? record.items.map(asRecord) : [record];
    });
  }
  return asArray(root.data).map(asRecord);
}

function mapDevice(item: Record<string, unknown>): PlatformDevice | null {
  const data = asRecord(item.device_data);
  const id = asNumber(item.id) ?? asNumber(data.id);
  const imei = asString(data.imei) ?? asString(item.imei);
  if (id == null || !imei) {
    return null;
  }
  return {
    id,
    name: asString(item.name) ?? asString(data.name) ?? imei,
    imei,
    odometerKm: parseDistanceKm(item.total_distance),
    latitude: asNumber(item.lat),
    longitude: asNumber(item.lng),
    speedKph: asNumber(item.speed),
    course: asNumber(item.course),
    address: cleanPlaceholder(asString(item.address)),
    lastUpdate: asString(item.time),
    timestamp: asNumber(item.timestamp),
    online: asString(item.online),
    engineStatus: cleanPlaceholder(asString(item.engine_status)),
    stopDuration: asString(item.stop_duration),
    protocol: cleanPlaceholder(asString(item.protocol)),
  };
}

function cleanPlaceholder(value: string | null): string | null {
  if (!value || value === "-") {
    return null;
  }
  return value;
}

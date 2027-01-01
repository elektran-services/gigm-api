import { lagosToday, parseDateParam, parseImeiParam } from "../lib/dates.js";
import { getDeviceByImei, listAccountDevices } from "../platform/devices.js";
import { loadDailyTotals } from "../platform/reports.js";
import type { PlatformDevice } from "../platform/types.js";

export async function getMileageReport(query: { imei?: unknown; date?: unknown }) {
  const imei = parseImeiParam(query.imei);
  const date = query.date == null || query.date === "" ? null : parseDateParam(query.date);
  const devices = imei ? [await getDeviceByImei(imei)] : await listAccountDevices();

  if (!date) {
    return {
      status: "ok",
      report: "mileage",
      scope: imei ? "device" : "account",
      asOfDate: lagosToday(),
      deviceCount: devices.length,
      devices: devices.map((device) => currentMileage(device)),
    };
  }

  const totals = await loadDailyTotals(devices, date);
  return {
    status: "ok",
    report: "mileage",
    scope: imei ? "device" : "account",
    date,
    deviceCount: devices.length,
    devices: devices.map((device) => {
      const day = totals.get(device.id);
      return {
        imei: device.imei,
        deviceName: device.name,
        date,
        distanceKm: day?.distanceKm ?? 0,
        odometerKm: device.odometerKm,
        moveDuration: day?.moveDuration ?? "0s",
        moveDurationSec: day?.moveDurationSec ?? 0,
        topSpeedKph: day?.topSpeedKph ?? 0,
        averageSpeedKph: day?.averageSpeedKph ?? 0,
        startAt: day?.startAt ?? null,
        endAt: day?.endAt ?? null,
      };
    }),
  };
}

function currentMileage(device: PlatformDevice) {
  return {
    imei: device.imei,
    deviceName: device.name,
    odometerKm: device.odometerKm,
    latitude: device.latitude,
    longitude: device.longitude,
    speedKph: device.speedKph,
    lastUpdate: device.lastUpdate,
    online: device.online,
  };
}

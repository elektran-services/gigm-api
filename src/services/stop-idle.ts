import { lagosToday, parseDateParam, parseImeiParam, timezoneOffsetHours } from "../lib/dates.js";
import {
  STOP_IDLE_FILTERS,
  appendDailyIdleEvent,
  buildDailyRollup,
  buildIdleNote,
  buildLiveSnapshot,
  buildStopIdleSummary,
  classifyStopIdleEvents,
  type StopIdleVehicle,
} from "../lib/stop-idle-format.js";
import { getDeviceByImei, listAccountDevices } from "../platform/devices.js";
import { loadHistoryStops } from "../platform/history.js";
import { loadDailyTotals, loadStopEvents } from "../platform/reports.js";
import type { DailyTotals, HistoryStop, PlatformDevice, StopEvent } from "../platform/types.js";

export async function getStopIdleReport(query: { imei?: unknown; date?: unknown }) {
  const imei = parseImeiParam(query.imei);
  const date = parseDateParam(query.date, lagosToday());
  const devices = imei ? [await getDeviceByImei(imei)] : await listAccountDevices();
  const [totals, reportStops, historyByDevice] = await Promise.all([
    loadDailyTotals(devices, date),
    loadStopEvents(devices, date),
    imei && devices[0] ? loadHistoryForDevice(devices[0], date) : Promise.resolve(new Map<number, HistoryStop[]>()),
  ]);

  const vehicles = devices.map((device) =>
    toVehicle(
      device,
      date,
      totals.get(device.id),
      reportStops.get(device.id) ?? [],
      historyByDevice.get(device.id) ?? [],
    ),
  );

  const report = {
    status: 0,
    cause: "OK",
    generatedAt: new Date().toISOString(),
    reportDate: date,
    timezone: timezoneOffsetHours(),
    deviceCount: vehicles.length,
    scanErrors: vehicles.filter((vehicle) => vehicle.error).length,
    filters: STOP_IDLE_FILTERS,
    summary: buildStopIdleSummary(vehicles),
    vehicles,
  };

  if (!imei) {
    return report;
  }

  return {
    ...report,
    filteredByImei: imei,
  };
}

async function loadHistoryForDevice(device: PlatformDevice, date: string): Promise<Map<number, HistoryStop[]>> {
  try {
    return new Map([[device.id, await loadHistoryStops(device.id, date)]]);
  } catch {
    return new Map([[device.id, []]]);
  }
}

function toVehicle(
  device: PlatformDevice,
  date: string,
  totals: DailyTotals | undefined,
  reportStops: StopEvent[],
  historyStops: HistoryStop[],
): StopIdleVehicle {
  const dailyRollup = buildDailyRollup(date, totals);
  const liveSnapshot = buildLiveSnapshot(device);
  const classified = classifyStopIdleEvents({ reportStops, historyStops });
  const idleEvents = appendDailyIdleEvent(classified.idleEvents, dailyRollup, liveSnapshot, date);

  return {
    imei: device.imei,
    deviceName: device.name.trim(),
    dailyRollup,
    liveSnapshot,
    stopEvents: classified.stopEvents,
    idleEvents,
    accOffEvents: classified.accOffEvents,
    idleNote: buildIdleNote(idleEvents, dailyRollup, classified.stopEvents.length + classified.accOffEvents.length),
    error: null,
  };
}

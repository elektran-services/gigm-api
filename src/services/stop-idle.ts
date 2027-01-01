import { lagosToday, parseDateParam, parseImeiParam } from "../lib/dates.js";
import { getDeviceByImei, listAccountDevices } from "../platform/devices.js";
import { loadHistoryStops } from "../platform/history.js";
import { loadDailyTotals, loadStopEvents } from "../platform/reports.js";
import type { HistoryStop, StopEvent } from "../platform/types.js";

export async function getStopIdleReport(query: { imei?: unknown; date?: unknown }) {
  const imei = parseImeiParam(query.imei);
  const date = parseDateParam(query.date, lagosToday());
  const devices = imei ? [await getDeviceByImei(imei)] : await listAccountDevices();
  const totals = await loadDailyTotals(devices, date);
  const includeEvents = Boolean(imei);

  const stopEvents = includeEvents ? await loadStopEvents(devices, date) : new Map<number, StopEvent[]>();
  const historyStops = includeEvents && devices[0] ? await loadHistoryStops(devices[0].id, date) : [];

  return {
    status: "ok",
    report: "stop-idle",
    scope: imei ? "device" : "account",
    date,
    deviceCount: devices.length,
    devices: devices.map((device) => {
      const day = totals.get(device.id);
      const events = includeEvents ? mergeStopIdleEvents(stopEvents.get(device.id) ?? [], historyStops) : undefined;
      const idleEvents = events?.filter((event) => event.kind === "idle") ?? [];
      const stops = events?.filter((event) => event.kind === "stop") ?? [];
      return {
        imei: device.imei,
        deviceName: device.name,
        date,
        stopCount: day?.stopCount ?? stops.length,
        stopDuration: day?.stopDuration ?? "0s",
        stopDurationSec: day?.stopDurationSec ?? 0,
        idleDuration: day?.idleDuration ?? "0s",
        idleDurationSec: day?.idleDurationSec ?? 0,
        engineWork: day?.engineWork ?? "0s",
        engineWorkSec: day?.engineWorkSec ?? 0,
        moveDuration: day?.moveDuration ?? "0s",
        moveDurationSec: day?.moveDurationSec ?? 0,
        ...(includeEvents
          ? {
              stops,
              idleEvents,
            }
          : {}),
      };
    }),
  };
}

function mergeStopIdleEvents(reportStops: StopEvent[], historyStops: HistoryStop[]) {
  if (historyStops.length === 0) {
    return reportStops.map((event) => ({
      kind: (event.idleDurationSec ?? 0) > 0 ? "idle" : "stop",
      ...event,
    }));
  }

  return historyStops.map((history, index) => {
    const report = reportStops[index];
    const idle =
      (history.idleDurationSec ?? 0) > 0 ||
      history.ignitionOn === true ||
      ((report?.idleDurationSec ?? 0) > 0);
    return {
      kind: idle ? "idle" : "stop",
      startedAt: report?.startedAt ?? history.startedAt,
      endedAt: report?.endedAt ?? history.endedAt,
      duration: report?.duration ?? history.duration,
      durationSec: report?.durationSec ?? history.durationSec,
      idleDuration: report?.idleDuration ?? history.idleDuration,
      idleDurationSec: report?.idleDurationSec ?? history.idleDurationSec,
      address: report?.address ?? history.address,
      latitude: report?.latitude ?? history.latitude,
      longitude: report?.longitude ?? history.longitude,
      ignitionOn: history.ignitionOn,
    };
  });
}

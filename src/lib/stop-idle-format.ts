import { platformTimeToIso } from "./dates.js";
import type { DailyTotals, HistoryStop, PlatformDevice, StopEvent } from "../platform/types.js";

export const STOP_IDLE_FILTERS = {
  minStopDurationMinutes: 5,
  minIdleDurationMinutes: 1,
  accStateEngineOn: 3,
  accStateEngineOff: 2,
  idleMaxMovementMeters: 500,
  idleMaxAvgSpeedKmh: 15,
} as const;

export type StopIdleEvent = {
  source: string;
  startTime: string;
  endTime: string;
  latitude: number;
  longitude: number;
  address: string | null;
  status: string | null;
  speedKmh: number | null;
  type: "stop" | "idle" | "acc_off";
  durationMs: number;
  durationMinutes: number;
  idleWithinStopMs?: number;
  idleWithinStopMinutes?: number;
  endLatitude?: number;
  endLongitude?: number;
  accState?: number;
  movementMeters?: number;
};

export type StopIdleDailyRollup = {
  statisticsDay: string;
  engineOnMs: number;
  engineOnMinutes: number;
  idleMs: number;
  idleMinutes: number;
  idlePercent: number | null;
};

export type StopIdleLiveSnapshot = {
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  status: string | null;
  parkDurationMs: number;
  parkDurationMinutes: number;
  accDurationMs: number | null;
  accDurationMinutes: number | null;
  moving: boolean;
  speedKmh: number;
  positionUpdatedAt: string | null;
};

export type StopIdleVehicle = {
  imei: string;
  deviceName: string;
  dailyRollup: StopIdleDailyRollup;
  liveSnapshot: StopIdleLiveSnapshot;
  stopEvents: StopIdleEvent[];
  idleEvents: StopIdleEvent[];
  accOffEvents: StopIdleEvent[];
  idleNote: string | null;
  error: string | null;
};

const MIN_STOP_MS = STOP_IDLE_FILTERS.minStopDurationMinutes * 60 * 1000;
const MIN_IDLE_MS = STOP_IDLE_FILTERS.minIdleDurationMinutes * 60 * 1000;

export function msToMinutes(ms: number): number {
  return Math.round((ms / 60000) * 100) / 100;
}

export function buildDailyRollup(date: string, totals: DailyTotals | undefined): StopIdleDailyRollup {
  const engineOnMs = Math.max(0, (totals?.engineWorkSec ?? 0) * 1000);
  const idleMs = Math.max(0, (totals?.idleDurationSec ?? 0) * 1000);
  return {
    statisticsDay: date,
    engineOnMs,
    engineOnMinutes: msToMinutes(engineOnMs),
    idleMs,
    idleMinutes: msToMinutes(idleMs),
    idlePercent: engineOnMs > 0 ? Math.round((idleMs / engineOnMs) * 1000) / 10 : null,
  };
}

export function buildLiveSnapshot(device: PlatformDevice): StopIdleLiveSnapshot {
  const speedKmh = device.speedKph ?? 0;
  const parkDurationMs = Math.max(0, (parseStopSeconds(device.stopDuration) ?? 0) * 1000);
  return {
    latitude: device.latitude,
    longitude: device.longitude,
    address: device.address,
    status: device.engineStatus ?? buildSnapshotStatus(device),
    parkDurationMs,
    parkDurationMinutes: msToMinutes(parkDurationMs),
    accDurationMs: null,
    accDurationMinutes: null,
    moving: speedKmh > 0,
    speedKmh,
    positionUpdatedAt: device.timestamp && device.timestamp > 0
      ? new Date(device.timestamp * 1000).toISOString()
      : platformTimeToIso(device.lastUpdate),
  };
}

export function classifyStopIdleEvents(options: {
  reportStops: StopEvent[];
  historyStops: HistoryStop[];
}): { stopEvents: StopIdleEvent[]; idleEvents: StopIdleEvent[]; accOffEvents: StopIdleEvent[] } {
  const sourceStops = options.historyStops.length > 0
    ? options.historyStops.map((history) => mergeHistoryStop(history, options.reportStops))
    : options.reportStops.map((stop) => ({ ...stop, ignitionOn: null, endLatitude: null, endLongitude: null, distanceKm: null, engineWorkSec: null }));

  const stopEvents: StopIdleEvent[] = [];
  const idleEvents: StopIdleEvent[] = [];
  const accOffEvents: StopIdleEvent[] = [];

  for (const stop of sourceStops) {
    const startTime = platformTimeToIso(stop.startedAt);
    const endTime = platformTimeToIso(stop.endedAt);
    if (!startTime || !endTime || stop.latitude == null || stop.longitude == null) {
      continue;
    }

    const durationMs = Math.max(0, (stop.durationSec ?? 0) * 1000);
    const idleMs = Math.max(0, (stop.idleDurationSec ?? 0) * 1000);
    const engineOn =
      stop.ignitionOn === true ||
      (stop.ignitionOn == null && (idleMs > 0 || (stop.engineWorkSec ?? 0) > 0));
    const engineOff = stop.ignitionOn === false || (stop.ignitionOn == null && !engineOn);
    const source = options.historyStops.length > 0 ? "history" : "stop_report";
    const base = {
      source,
      startTime,
      endTime,
      latitude: stop.latitude,
      longitude: stop.longitude,
      address: stop.address,
      status: stop.status ?? (engineOn ? "ACC On" : engineOff ? "ACC Off" : "Stopped"),
      speedKmh: stop.speedKmh,
    };

    if (engineOn && Math.max(idleMs, durationMs) >= MIN_IDLE_MS) {
      const idleDurationMs = idleMs > 0 ? idleMs : durationMs;
      idleEvents.push({
        ...base,
        type: "idle",
        durationMs: idleDurationMs,
        durationMinutes: msToMinutes(idleDurationMs),
        idleWithinStopMs: idleMs > 0 ? idleMs : undefined,
        idleWithinStopMinutes: idleMs > 0 ? msToMinutes(idleMs) : undefined,
      });
    }

    if (engineOff && durationMs >= MIN_STOP_MS) {
      stopEvents.push({
        ...base,
        type: "stop",
        durationMs,
        durationMinutes: msToMinutes(durationMs),
        idleWithinStopMs: idleMs > 0 ? idleMs : undefined,
        idleWithinStopMinutes: idleMs > 0 ? msToMinutes(idleMs) : undefined,
      });
    }

    if (engineOff && durationMs > 0) {
      const movementMeters = movementFromStop(stop);
      accOffEvents.push({
        source,
        startTime,
        endTime,
        durationMs,
        durationMinutes: msToMinutes(durationMs),
        latitude: stop.latitude,
        longitude: stop.longitude,
        endLatitude: stop.endLatitude ?? undefined,
        endLongitude: stop.endLongitude ?? undefined,
        address: stop.address,
        status: null,
        speedKmh: null,
        accState: STOP_IDLE_FILTERS.accStateEngineOff,
        movementMeters,
        type: "acc_off",
      });
    }
  }

  return { stopEvents, idleEvents, accOffEvents };
}

export function appendDailyIdleEvent(
  idleEvents: StopIdleEvent[],
  dailyRollup: StopIdleDailyRollup,
  liveSnapshot: StopIdleLiveSnapshot,
  reportDate: string,
): StopIdleEvent[] {
  if (dailyRollup.idleMs < MIN_IDLE_MS || idleEvents.length > 0) {
    return idleEvents;
  }
  if (liveSnapshot.latitude == null || liveSnapshot.longitude == null) {
    return idleEvents;
  }
  return [
    ...idleEvents,
    {
      type: "idle",
      source: "daily_report",
      startTime: `${reportDate}T00:00:00.000Z`,
      endTime: `${reportDate}T23:59:59.000Z`,
      durationMs: dailyRollup.idleMs,
      durationMinutes: msToMinutes(dailyRollup.idleMs),
      latitude: liveSnapshot.latitude,
      longitude: liveSnapshot.longitude,
      address: liveSnapshot.address,
      status: `Daily idle total (${dailyRollup.statisticsDay})`,
      speedKmh: null,
    },
  ];
}

export function buildIdleNote(
  idleEvents: StopIdleEvent[],
  dailyRollup: StopIdleDailyRollup,
  stopCount: number,
): string | null {
  if (idleEvents.length > 0) {
    return null;
  }
  if (dailyRollup.idleMs > 0) {
    return `Daily idle total is ${Math.round(dailyRollup.idleMs / 60000)} min but no segment breakdown was returned for this day.`;
  }
  if (dailyRollup.engineOnMs === 0 && stopCount === 0) {
    return "Vehicle did not move on this day.";
  }
  if (dailyRollup.engineOnMs === 0) {
    return "No engine-on time for this day; all parking segments were ACC OFF.";
  }
  if (stopCount > 0) {
    return "Parking segments were ACC OFF with no idle time for this day.";
  }
  return "No idle segments were recorded for this day.";
}

export function buildStopIdleSummary(vehicles: StopIdleVehicle[]) {
  let totalStopEvents = 0;
  let totalIdleEvents = 0;
  let totalAccOffEvents = 0;
  let totalStopDurationMs = 0;
  let totalIdleDurationMs = 0;
  let totalAccOffDurationMs = 0;
  let vehiclesWithData = 0;

  for (const vehicle of vehicles) {
    const hasData =
      vehicle.stopEvents.length > 0 ||
      vehicle.idleEvents.length > 0 ||
      vehicle.accOffEvents.length > 0 ||
      vehicle.dailyRollup.engineOnMs > 0 ||
      vehicle.dailyRollup.idleMs > 0;
    if (hasData) {
      vehiclesWithData += 1;
    }
    for (const event of vehicle.stopEvents) {
      totalStopEvents += 1;
      totalStopDurationMs += event.durationMs;
    }
    for (const event of vehicle.idleEvents) {
      totalIdleEvents += 1;
      totalIdleDurationMs += event.durationMs;
    }
    for (const event of vehicle.accOffEvents) {
      totalAccOffEvents += 1;
      totalAccOffDurationMs += event.durationMs;
    }
  }

  return {
    totalStopEvents,
    totalIdleEvents,
    totalAccOffEvents,
    totalStopDurationMs,
    totalStopDurationMinutes: msToMinutes(totalStopDurationMs),
    totalIdleDurationMs,
    totalIdleDurationMinutes: msToMinutes(totalIdleDurationMs),
    totalAccOffDurationMs,
    totalAccOffDurationMinutes: msToMinutes(totalAccOffDurationMs),
    vehiclesWithData,
  };
}

function mergeHistoryStop(history: HistoryStop, reportStops: StopEvent[]): HistoryStop {
  const match = reportStops.find((stop) => sameStart(stop.startedAt, history.startedAt));
  return {
    ...history,
    address: match?.address ?? history.address,
    latitude: history.latitude ?? match?.latitude ?? null,
    longitude: history.longitude ?? match?.longitude ?? null,
    speedKmh: history.speedKmh ?? match?.speedKmh ?? null,
    status: history.status ?? match?.status ?? null,
  };
}

function sameStart(left: string | null, right: string | null): boolean {
  const leftIso = platformTimeToIso(left);
  const rightIso = platformTimeToIso(right);
  return Boolean(leftIso && rightIso && leftIso === rightIso);
}

function movementFromStop(stop: HistoryStop | (StopEvent & { endLatitude: number | null; endLongitude: number | null; distanceKm: number | null })): number {
  if (stop.distanceKm != null && Number.isFinite(stop.distanceKm)) {
    return Math.round(stop.distanceKm * 1000);
  }
  if (
    stop.latitude != null &&
    stop.longitude != null &&
    stop.endLatitude != null &&
    stop.endLongitude != null
  ) {
    return Math.round(haversineMeters(stop.latitude, stop.longitude, stop.endLatitude, stop.endLongitude));
  }
  return 0;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radius = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildSnapshotStatus(device: PlatformDevice): string | null {
  if ((device.speedKph ?? 0) > 0) {
    return "Moving";
  }
  if (device.stopDuration) {
    return `Stopped ${device.stopDuration}`;
  }
  return device.online;
}

function parseStopSeconds(value: string | null): number | null {
  if (!value) {
    return null;
  }
  const hours = Number(value.match(/(\d+)\s*h/i)?.[1] ?? 0);
  const minutes = Number(value.match(/(\d+)\s*min/i)?.[1] ?? 0);
  const seconds = Number(value.match(/(\d+)\s*s/i)?.[1] ?? 0);
  if (!/[hms]|min/i.test(value)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

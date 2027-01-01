import { asArray, asNumber, asRecord, asString, parseDurationSeconds, parseIgnition } from "../lib/parse.js";
import { dayWindow } from "../lib/dates.js";
import { platformRequest } from "./client.js";
import type { HistoryStop } from "./types.js";

export async function loadHistoryStops(deviceId: number, date: string): Promise<HistoryStop[]> {
  const window = dayWindow(date);
  const payload = await platformRequest<unknown>("/api/get_history", {
    query: {
      device_id: deviceId,
      from_date: window.fromDate,
      from_time: window.fromTime,
      to_date: window.toDate,
      to_time: window.toTime,
    },
  });

  return asArray(asRecord(payload).items)
    .map(asRecord)
    .filter((group) => asNumber(group.status) === 2)
    .map((group) => {
      const points = asArray(group.items).map(asRecord);
      const first = points[0] ?? {};
      const ignitionFlags = points.map((point) => parseIgnition(point.other)).filter((flag) => flag !== null);
      const ignitionOn =
        ignitionFlags.length === 0 ? null : ignitionFlags.filter(Boolean).length >= ignitionFlags.length / 2;
      const duration = asString(group.time);
      const idleSeconds = parseDurationSeconds(group.engine_idle);
      return {
        startedAt: asString(group.show) ?? asString(group.raw_time),
        endedAt: asString(group.left),
        duration,
        durationSec: asNumber(group.time_seconds) ?? parseDurationSeconds(duration),
        idleDuration: asString(group.engine_idle),
        idleDurationSec: idleSeconds,
        address: null,
        latitude: asNumber(first.latitude) ?? asNumber(first.lat),
        longitude: asNumber(first.longitude) ?? asNumber(first.lng),
        ignitionOn,
      } satisfies HistoryStop;
    });
}

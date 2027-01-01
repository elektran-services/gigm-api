import assert from "node:assert/strict";
import test from "node:test";
import { platformTimeToIso, timezoneOffsetHours } from "../src/lib/dates.ts";
import {
  buildDailyRollup,
  buildIdleNote,
  classifyStopIdleEvents,
  msToMinutes,
} from "../src/lib/stop-idle-format.ts";
import type { HistoryStop, StopEvent } from "../src/platform/types.ts";

test("converts platform stop times to ISO and uses Lagos offset", () => {
  assert.equal(timezoneOffsetHours("Africa/Lagos"), 1);
  assert.equal(platformTimeToIso("30-12-2026 00:06:20"), "2026-12-29T23:06:20.000Z");
  assert.equal(platformTimeToIso("2026-12-30 00:06:20"), "2026-12-29T23:06:20.000Z");
});

test("classifies ACC-off history stops into sample stop and acc-off keys", () => {
  const historyStops: HistoryStop[] = [
    {
      startedAt: "2026-12-30 00:06:20",
      endedAt: "30-12-2026 08:08:48",
      duration: "8h 2min 28s",
      durationSec: 28948,
      idleDuration: "0s",
      idleDurationSec: 0,
      address: null,
      latitude: 6.617783,
      longitude: 3.303655,
      speedKmh: 12,
      status: "ACC Off",
      ignitionOn: false,
      endLatitude: 6.617522,
      endLongitude: 3.303157,
      distanceKm: 0.17,
      engineWorkSec: 0,
    },
  ];
  const reportStops: StopEvent[] = [
    {
      startedAt: "30-12-2026 00:06:20",
      endedAt: "30-12-2026 08:08:48",
      duration: "8h 2min 28s",
      durationSec: 28948,
      idleDuration: "0s",
      idleDurationSec: 0,
      address: "Oshudairo Street, Ikeja, LA, Nigeria",
      latitude: 6.617783,
      longitude: 3.303655,
      speedKmh: null,
      status: "Stopped",
    },
  ];

  const classified = classifyStopIdleEvents({ reportStops, historyStops });
  assert.equal(classified.stopEvents.length, 1);
  assert.equal(classified.idleEvents.length, 0);
  assert.equal(classified.accOffEvents.length, 1);
  assert.equal(classified.stopEvents[0]?.type, "stop");
  assert.equal(classified.stopEvents[0]?.source, "history");
  assert.equal(classified.stopEvents[0]?.address, "Oshudairo Street, Ikeja, LA, Nigeria");
  assert.equal(classified.stopEvents[0]?.durationMs, 28948000);
  assert.equal(classified.stopEvents[0]?.durationMinutes, msToMinutes(28948000));
  assert.equal(classified.accOffEvents[0]?.type, "acc_off");
  assert.equal(classified.accOffEvents[0]?.accState, 2);
  assert.equal(classified.accOffEvents[0]?.movementMeters, 170);
});

test("builds daily rollup keys from engine work and idle totals", () => {
  const rollup = buildDailyRollup("2026-12-30", {
    deviceName: "MMA 217 XA",
    distanceKm: 324.18,
    moveDuration: "7h 13min 5s",
    moveDurationSec: 25985,
    stopDuration: "16h 37min 33s",
    stopDurationSec: 59853,
    stopCount: 7,
    idleDuration: "0s",
    idleDurationSec: 0,
    engineWork: "5h 44min 27s",
    engineWorkSec: 20667,
    topSpeedKph: 83,
    averageSpeedKph: 31,
    startAt: "30-12-2026 00:06:20",
    endAt: "30-12-2026 23:57:04",
  });

  assert.equal(rollup.statisticsDay, "2026-12-30");
  assert.equal(rollup.engineOnMs, 20667000);
  assert.equal(rollup.idleMs, 0);
  assert.equal(rollup.idlePercent, 0);
});

test("returns zero rollup and a no-movement note when a vehicle did not move", () => {
  const rollup = buildDailyRollup("2027-01-01", undefined);
  assert.equal(rollup.engineOnMs, 0);
  assert.equal(rollup.idleMs, 0);
  assert.equal(rollup.idlePercent, null);
  assert.equal(buildIdleNote([], rollup, 0), "Vehicle did not move on this day.");
});

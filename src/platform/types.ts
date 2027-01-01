export type PlatformDevice = {
  id: number;
  name: string;
  imei: string;
  odometerKm: number | null;
  latitude: number | null;
  longitude: number | null;
  speedKph: number | null;
  lastUpdate: string | null;
  online: string | null;
};

export type DailyTotals = {
  deviceName: string;
  distanceKm: number | null;
  moveDuration: string | null;
  moveDurationSec: number | null;
  stopDuration: string | null;
  stopDurationSec: number | null;
  stopCount: number | null;
  idleDuration: string | null;
  idleDurationSec: number | null;
  engineWork: string | null;
  engineWorkSec: number | null;
  topSpeedKph: number | null;
  averageSpeedKph: number | null;
  startAt: string | null;
  endAt: string | null;
};

export type StopEvent = {
  startedAt: string | null;
  endedAt: string | null;
  duration: string | null;
  durationSec: number | null;
  idleDuration: string | null;
  idleDurationSec: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type HistoryStop = StopEvent & {
  ignitionOn: boolean | null;
};

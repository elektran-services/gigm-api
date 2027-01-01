export type PlatformDevice = {
  id: number;
  name: string;
  imei: string;
  odometerKm: number | null;
  latitude: number | null;
  longitude: number | null;
  speedKph: number | null;
  course: number | null;
  address: string | null;
  lastUpdate: string | null;
  timestamp: number | null;
  online: string | null;
  engineStatus: string | null;
  stopDuration: string | null;
  protocol: string | null;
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
  speedKmh: number | null;
  status: string | null;
};

export type HistoryStop = StopEvent & {
  ignitionOn: boolean | null;
  endLatitude: number | null;
  endLongitude: number | null;
  distanceKm: number | null;
  engineWorkSec: number | null;
};

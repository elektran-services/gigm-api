import { lagosToday, parseDateParam, parseImeiParam } from "../lib/dates.js";
import {
  PREVENTIVE_MAINTENANCE_KM,
  SCHEDULED_MAINTENANCE_KM,
  buildMaintenanceInterval,
} from "../lib/mileage-math.js";
import { getDeviceByImei, listAccountDevices } from "../platform/devices.js";
import { loadDailyTotals } from "../platform/reports.js";
import type { PlatformDevice } from "../platform/types.js";

type MileageVehicle = {
  imei: string;
  deviceName: string;
  location: {
    latitude: number | null;
    longitude: number | null;
    address: string | null;
    speedKmh: number;
    speedRaw: number;
    course: number | null;
    status: string | null;
    moving: boolean;
    positionUpdatedAt: string | null;
    gpsSource: string;
  };
  currentOdometerKm: number | null;
  lastStatisticsDay: string;
  scheduledMaintenance: ReturnType<typeof buildMaintenanceInterval>;
  preventiveMaintenance: ReturnType<typeof buildMaintenanceInterval>;
  error: string | null;
  date?: string;
  distanceKm?: number;
};

export async function getMileageReport(query: { imei?: unknown; date?: unknown }) {
  const imei = parseImeiParam(query.imei);
  const date = query.date == null || query.date === "" ? null : parseDateParam(query.date);
  const devices = imei ? [await getDeviceByImei(imei)] : await listAccountDevices();
  const asOfDate = date ?? lagosToday();
  const totals = date ? await loadDailyTotals(devices, date) : null;

  const vehicles = devices.map((device) => {
    const vehicle = toVehicle(device, asOfDate);
    if (date) {
      vehicle.date = date;
      vehicle.distanceKm = totals?.get(device.id)?.distanceKm ?? 0;
    }
    return vehicle;
  });

  const report = {
    status: 0,
    cause: "OK",
    generatedAt: new Date().toISOString(),
    asOfDate,
    deviceCount: vehicles.length,
    mileageErrors: vehicles.filter((vehicle) => vehicle.error).length,
    thresholds: {
      scheduledMaintenanceKm: SCHEDULED_MAINTENANCE_KM,
      preventiveMaintenanceKm: PREVENTIVE_MAINTENANCE_KM,
    },
    summary: {
      atScheduledMaintenance: vehicles.filter((vehicle) => vehicle.scheduledMaintenance?.atThreshold).length,
      atPreventiveMaintenance: vehicles.filter((vehicle) => vehicle.preventiveMaintenance?.atThreshold).length,
      scheduledAlmostDue: vehicles.filter((vehicle) => vehicle.scheduledMaintenance?.status === "almost").length,
      preventiveAlmostDue: vehicles.filter((vehicle) => vehicle.preventiveMaintenance?.status === "almost").length,
    },
    vehicles,
  };

  if (!imei) {
    return report;
  }

  const { status, ...reportBody } = report;
  return {
    ...buildLegacyFlat(vehicles[0], imei),
    ...reportBody,
    filteredByImei: imei,
    apiStatus: status,
  };
}

function toVehicle(device: PlatformDevice, asOfDate: string): MileageVehicle {
  const speedKmh = device.speedKph ?? 0;
  const error = device.odometerKm == null ? "No odometer" : null;
  return {
    imei: device.imei,
    deviceName: device.name.trim(),
    location: {
      latitude: device.latitude,
      longitude: device.longitude,
      address: device.address,
      speedKmh,
      speedRaw: Math.round(speedKmh * 1000),
      course: device.course,
      status: device.engineStatus ?? buildLocationStatus(device),
      moving: speedKmh > 0,
      positionUpdatedAt: toIsoTime(device),
      gpsSource: device.protocol ?? "gps",
    },
    currentOdometerKm: device.odometerKm,
    lastStatisticsDay: asOfDate,
    scheduledMaintenance: buildMaintenanceInterval(device.odometerKm, SCHEDULED_MAINTENANCE_KM, "scheduled"),
    preventiveMaintenance: buildMaintenanceInterval(device.odometerKm, PREVENTIVE_MAINTENANCE_KM, "preventive"),
    error,
  };
}

function buildLegacyFlat(vehicle: MileageVehicle | undefined, imei: string) {
  if (!vehicle) {
    return {
      longitude: null,
      latitude: null,
      speed: "0.00",
      imei,
      device: "",
      time: "",
      cumulativeDistance: "0.00",
      status: "error",
      msg: "No mileage data for this device",
    };
  }

  return {
    longitude: vehicle.location.longitude,
    latitude: vehicle.location.latitude,
    speed: vehicle.location.speedKmh.toFixed(2),
    imei: vehicle.imei,
    device: vehicle.deviceName,
    time: formatLegacyTime(vehicle.location.positionUpdatedAt),
    cumulativeDistance:
      vehicle.currentOdometerKm != null && Number.isFinite(vehicle.currentOdometerKm)
        ? String(vehicle.currentOdometerKm)
        : "0.00",
    status: "ok",
    msg: "Data returned successfully",
  };
}

function buildLocationStatus(device: PlatformDevice): string | null {
  const parts = [device.online, device.stopDuration ? `Stopped ${device.stopDuration}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : null;
}

function toIsoTime(device: PlatformDevice): string | null {
  if (device.timestamp && device.timestamp > 0) {
    return new Date(device.timestamp * 1000).toISOString();
  }
  return parsePlatformTime(device.lastUpdate);
}

function parsePlatformTime(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const match = value.match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const [, day, month, year, hour, minute, second] = match;
  return new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}+01:00`).toISOString();
}

function formatLegacyTime(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 19).replace("T", " ");
}

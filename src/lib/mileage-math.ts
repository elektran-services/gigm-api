export const SCHEDULED_MAINTENANCE_KM = 5000;
export const PREVENTIVE_MAINTENANCE_KM = 10000;
const SEGMENT_COMPLETION_MARGIN_KM = 1;
const ALMOST_DUE_BUFFER_KM = 500;

export type MaintenanceType = "scheduled" | "preventive";
export type MaintenanceStatus = "good" | "almost" | "due" | "at_threshold";

export type MaintenanceInterval = {
  type: MaintenanceType;
  intervalKm: number;
  label: string;
  referenceOdometerKm: number;
  distanceSinceReferenceKm: number;
  remainingKm: number;
  percentInSegment: number;
  status: MaintenanceStatus;
  atThreshold: boolean;
};

export function buildMaintenanceInterval(
  currentOdometerKm: number | null,
  intervalKm: number,
  type: MaintenanceType,
): MaintenanceInterval | null {
  if (currentOdometerKm == null || !Number.isFinite(currentOdometerKm)) {
    return null;
  }

  const referenceOdometerKm = Math.floor(currentOdometerKm / intervalKm) * intervalKm;
  const distanceSinceReferenceKm = currentOdometerKm - referenceOdometerKm;
  const remainingKm = intervalKm - distanceSinceReferenceKm;
  const atThreshold = distanceSinceReferenceKm >= intervalKm - SEGMENT_COMPLETION_MARGIN_KM;

  let status: MaintenanceStatus = "good";
  if (atThreshold) {
    status = "at_threshold";
  } else if (remainingKm <= 0) {
    status = "due";
  } else if (remainingKm <= ALMOST_DUE_BUFFER_KM) {
    status = "almost";
  }

  return {
    type,
    intervalKm,
    label: type === "scheduled" ? "Scheduled maintenance (5000 km)" : "Preventive maintenance (10000 km)",
    referenceOdometerKm,
    distanceSinceReferenceKm: round2(distanceSinceReferenceKm),
    remainingKm: round2(remainingKm),
    percentInSegment: round2((distanceSinceReferenceKm / intervalKm) * 100),
    status,
    atThreshold,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

import assert from "node:assert/strict";
import test from "node:test";
import { buildMaintenanceInterval } from "../src/lib/mileage-math.ts";

test("builds scheduled and preventive maintenance keys from odometer", () => {
  const scheduled = buildMaintenanceInterval(133414.998, 5000, "scheduled");
  const preventive = buildMaintenanceInterval(133414.998, 10000, "preventive");

  assert.equal(scheduled?.referenceOdometerKm, 130000);
  assert.equal(scheduled?.distanceSinceReferenceKm, 3415);
  assert.equal(scheduled?.remainingKm, 1585);
  assert.equal(scheduled?.status, "good");
  assert.equal(preventive?.remainingKm, 6585);
  assert.equal(preventive?.label, "Preventive maintenance (10000 km)");
});

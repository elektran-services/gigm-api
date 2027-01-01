import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDistanceKm,
  parseDurationSeconds,
  parseIgnition,
  parseMapPoint,
  stripHtml,
} from "../src/lib/parse.ts";
import { parseDateParam, parseImeiParam } from "../src/lib/dates.ts";

test("parses distance and duration values from platform reports", () => {
  assert.equal(parseDistanceKm("81.23 Km"), 81.23);
  assert.equal(parseDurationSeconds("18h 24min 37s"), 66277);
  assert.equal(parseDurationSeconds("0s"), 0);
});

test("parses stop locations and ignition flags", () => {
  assert.equal(stripHtml("<a href='https://maps.google.com/maps?q=6.7276,3.41627'>PetroData</a>"), "PetroData");
  assert.deepEqual(parseMapPoint("https://maps.google.com/maps?q=6.7276,3.41627"), {
    latitude: 6.7276,
    longitude: 3.41627,
  });
  assert.equal(parseIgnition("<info><ignition>false</ignition></info>"), false);
});

test("validates date and imei query values", () => {
  assert.equal(parseDateParam("2026-12-31"), "2026-12-31");
  assert.equal(parseImeiParam("358657104989996"), "358657104989996");
});

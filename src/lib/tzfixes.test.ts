/**
 * Tests for tzfixes.ts: Alberta's permanent UTC-6 from 2026-11-01 must
 * come out right whether or not the runtime's tz data knows about it.
 * The stale case is forced with setTzDataStaleForTesting, since CI's
 * Node may already ship tzdata 2026c or later.
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  computeDayOffset,
  earliestTransitionAcross,
  nextDstTransition,
  weekdayShort,
  zoneOffsetMinutes,
} from "./time";
import { zoneAbbreviation } from "./timezones";
import { setTzDataStaleForTesting } from "./tzfixes";

const SUMMER_2026 = new Date("2026-07-01T18:00:00Z");
const JUST_BEFORE = new Date("2026-11-01T07:59:00Z"); // 01:59 MDT
const JUST_AFTER = new Date("2026-11-01T08:01:00Z"); // would be 01:01 MST under old rules
const WINTER_2027 = new Date("2027-01-15T18:00:00Z");
const WINTER_2025 = new Date("2025-01-15T18:00:00Z");

describe.each([
  ["auto-detected tz data", null],
  ["stale tz data", true],
])("Alberta Time with %s", (_label, stale) => {
  afterEach(() => setTzDataStaleForTesting(null));

  it("stays at UTC-6 across 2026-11-01", () => {
    setTzDataStaleForTesting(stale);
    for (const at of [SUMMER_2026, JUST_BEFORE, JUST_AFTER, WINTER_2027]) {
      expect(zoneOffsetMinutes(at, "America/Edmonton")).toBe(-360);
    }
  });

  it("keeps history: winter 2025 was UTC-7", () => {
    setTzDataStaleForTesting(stale);
    expect(zoneOffsetMinutes(WINTER_2025, "America/Edmonton")).toBe(-420);
  });

  it("labels the zone ABT after the change and MDT before", () => {
    setTzDataStaleForTesting(stale);
    expect(zoneAbbreviation("America/Edmonton", SUMMER_2026)).toBe("UTC-6 (MDT)");
    expect(zoneAbbreviation("America/Edmonton", WINTER_2027)).toBe("UTC-6 (ABT)");
    expect(zoneAbbreviation("America/Yellowknife", WINTER_2027)).toBe("UTC-6 (ABT)");
  });

  it("reports no fall-back transition for Alberta", () => {
    setTzDataStaleForTesting(stale);
    expect(nextDstTransition("America/Edmonton", new Date("2026-10-01T00:00:00Z"))).toBeNull();
  });

  it("does not let Alberta win the earliest-transition race in autumn 2026", () => {
    setTzDataStaleForTesting(stale);
    // New York still falls back on 2026-11-01 at 06:00Z; Alberta must not
    // report its own phantom transition two hours later.
    const t = earliestTransitionAcross(
      ["America/Edmonton", "America/New_York"],
      new Date("2026-10-01T00:00:00Z"),
    );
    expect(t?.tz).toBe("America/New_York");
  });

  it("puts 9am Calgary at 10am Chicago in winter 2027", () => {
    setTzDataStaleForTesting(stale);
    const r = computeDayOffset("America/Edmonton", "America/Chicago", "2027-01-15", 9);
    expect(r.cell.hour).toBe(9);
    expect(r.cell.instant.toISOString()).toBe("2027-01-15T15:00:00.000Z");
  });

  it("gets the weekday right near midnight", () => {
    setTzDataStaleForTesting(stale);
    // 06:30Z is 00:30 Saturday at UTC-6, but 23:30 Friday at the old UTC-7.
    expect(weekdayShort(new Date("2027-01-16T06:30:00Z"), "America/Edmonton")).toMatch(/Sat/);
  });
});

describe("zones without fixes", () => {
  it("are untouched", () => {
    setTzDataStaleForTesting(true);
    try {
      expect(zoneOffsetMinutes(WINTER_2027, "America/Denver")).toBe(-420);
      expect(zoneAbbreviation("America/Denver", WINTER_2027)).toBe("UTC-7 (MST)");
    } finally {
      setTzDataStaleForTesting(null);
    }
  });
});

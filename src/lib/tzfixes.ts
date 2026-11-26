/**
 * Corrections for time-zone rule changes that are newer than the tz data
 * shipped in the user's browser.
 *
 * Every offset in the app comes from `Intl`, which reads the IANA tz data
 * baked into the browser (ICU). When a government changes its clocks, the
 * fix reaches users only once their browser updates, and old browsers can
 * lag for months. Separately, the names Intl prints come from CLDR, which
 * can keep calling a zone by its old name long after the rules changed.
 *
 * Each `TzFix` here describes one such change:
 *
 *   - After `from`, if the runtime's tz data is stale (detected by probing
 *     a known instant), offsets are taken from `proxyTz` instead: an
 *     existing zone whose rules from then on match the new law.
 *   - After `from`, the zone is always labelled `abbreviation`, whatever
 *     Intl says, because CLDR's name is wrong even in up-to-date browsers.
 *
 * Remove an entry once every supported browser ships the change and a
 * correct name for it.
 */

/** One rule change the runtime may not know about yet. */
export interface TzFix {
  /** IANA zones the change applies to (the canonical zone plus its links). */
  zones: string[];
  /** First instant the new rules apply. */
  from: Date;
  /** Existing zone whose rules match the new law for every instant after `from`. */
  proxyTz: string;
  /** Short name to show after `from`, e.g. "ABT". */
  abbreviation: string;
  /** An instant after `from` used to test whether the runtime knows the change. */
  probe: Date;
  /** Offset (minutes east of UTC) up-to-date tz data gives at `probe`. */
  probeOffsetMinutes: number;
}

export const TZ_FIXES: TzFix[] = [
  {
    // Alberta stays on UTC-6 year-round ("Alberta Time", ABT) from the
    // moment clocks would have fallen back on 2026-11-01 at 02:00 MDT.
    // IANA modelled this in tzdata 2026c. America/Regina has been fixed at
    // UTC-6 for decades, so it matches Alberta's clock from then on.
    // America/Yellowknife has been a link to America/Edmonton since 2023.
    zones: ["America/Edmonton", "America/Yellowknife"],
    from: new Date("2026-11-01T08:00:00Z"),
    proxyTz: "America/Regina",
    abbreviation: "ABT",
    probe: new Date("2027-01-15T12:00:00Z"),
    probeOffsetMinutes: -360,
  },
];

const _staleCache = new Map<TzFix, boolean>();
let _staleOverride: boolean | null = null;

/**
 * Force the stale-tz-data check to a fixed answer. Tests use this to
 * exercise the proxy path on a runtime that already has current tz data.
 * Pass null to go back to probing the runtime.
 */
export function setTzDataStaleForTesting(stale: boolean | null): void {
  _staleOverride = stale;
  _staleCache.clear();
}

/** The fix covering `tz` at `instant`, or undefined if none applies. */
function activeFix(tz: string, instant: Date): TzFix | undefined {
  return TZ_FIXES.find((f) => f.zones.includes(tz) && instant.getTime() >= f.from.getTime());
}

/** True when the runtime's tz data predates `fix`. Probed once per fix. */
function runtimeIsStale(fix: TzFix): boolean {
  if (_staleOverride !== null) return _staleOverride;
  const cached = _staleCache.get(fix);
  if (cached !== undefined) return cached;
  const stale = rawOffsetMinutes(fix.probe, fix.zones[0]) !== fix.probeOffsetMinutes;
  _staleCache.set(fix, stale);
  return stale;
}

/**
 * The IANA zone to hand to Intl for `tz` at `instant`. Usually `tz`
 * itself. When the runtime predates a rule change that applies at
 * `instant`, the change's proxy zone, which gives the right offset.
 */
export function effectiveTz(tz: string, instant: Date): string {
  const fix = activeFix(tz, instant);
  if (!fix || !runtimeIsStale(fix)) return tz;
  return fix.proxyTz;
}

/**
 * The short name to show for `tz` at `instant` in place of Intl's, or
 * null to use Intl's own.
 */
export function abbreviationOverride(tz: string, instant: Date): string | null {
  return activeFix(tz, instant)?.abbreviation ?? null;
}

/**
 * Offset straight from Intl, with no fixes applied. Kept separate from
 * time.ts's zoneOffsetMinutes so probing can't recurse into the fixes.
 */
function rawOffsetMinutes(instant: Date, tz: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(instant);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
    );
    return Math.round((asUtc - instant.getTime()) / 60_000);
  } catch {
    return null;
  }
}

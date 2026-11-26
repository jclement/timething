/**
 * Pick the theme class before first paint so dark-mode users never see a
 * white flash. Loaded as a blocking <script src> in <head> rather than
 * inline so the Content-Security-Policy (public/_headers) needs no
 * 'unsafe-inline' or hash. Keep the storage key in sync with src/lib/storage.ts.
 */
(function () {
  try {
    var pref = localStorage.getItem("timething:theme") || "system";
    var dark =
      pref === "dark" ||
      (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (_) {
    // localStorage blocked (private mode etc.): fall back to light.
  }
})();

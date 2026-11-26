/**
 * Content-Security-Policy check against the production build.
 *
 * Runs only in the "csp" Playwright project, which serves `dist/` through
 * `vite preview` (workerd + Workers Static Assets), so public/_headers is
 * applied exactly as in production. The dev server can't be used: Vite
 * injects inline scripts the production CSP rightly blocks.
 *
 * Every securitypolicyviolation event fails the test, so a new feature
 * that needs a new source shows up here rather than silently broken in
 * production. The walk covers each resource type the app uses: bundled
 * JS, Google Fonts, the PWA service worker, and the react-pdf export
 * (which compiles WebAssembly and downloads a blob).
 */

import { expect, test, type Page } from "@playwright/test";

/** Record CSP violations from the first byte of every document. */
async function trackViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  await page.exposeFunction("__cspViolation", (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const report = `${e.effectiveDirective} blocked ${e.blockedURI || "(inline)"} at ${e.sourceFile}:${e.lineNumber}`;
      (window as unknown as { __cspViolation: (v: string) => void }).__cspViolation(report);
    });
  });
  page.on("console", (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  return violations;
}

test("production CSP is sent and nothing violates it", async ({ page, request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");

  const violations = await trackViolations(page);

  await page.goto("/");
  await expect(page.getByRole("button", { name: /Export PDF/i })).toBeVisible();

  // Google Fonts stylesheet + font files load (style-src / font-src).
  await expect
    .poll(() => page.evaluate(() => document.fonts.check('16px "Inter"')), { timeout: 10_000 })
    .toBe(true);

  // Theme bootstrap ran from public/theme-init.js (script-src 'self').
  await page.getByRole("button", { name: /Theme:/i }).click();

  // Adding a zone exercises the search dropdown and the row editor.
  const search = page.getByPlaceholder(/Add a city, country, or time zone/i);
  await search.fill("Calgary");
  await search.press("Enter");
  await expect(page.getByText("Calgary").first()).toBeVisible();

  // The client PDF path: lazy chunk, yoga WebAssembly, blob download.
  const download = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: /Export PDF/i }).click();
  expect((await download).suggestedFilename()).toMatch(/^timething-.*\.pdf$/);

  // Service worker registers (worker-src 'self').
  await expect
    .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), {
      timeout: 10_000,
    })
    .toBe(true);

  for (const path of ["/about", "/privacy"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
  }

  expect(violations).toEqual([]);
});

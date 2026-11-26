import { test } from "@playwright/test";
test("repro", async ({ page }) => {
  page.on("console", (m) => console.log("CONSOLE", m.type(), m.text().slice(0, 300)));
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message, e.stack?.slice(0, 600)));
  await page.goto("/");
  const search = page.getByPlaceholder(/Add a city, country, or time zone/i);
  for (const c of ["Calgary", "Denver", "Houston", "Riyadh"]) {
    await search.fill(c);
    await search.press("Enter");
    await page.waitForTimeout(300);
  }
  await page
    .getByRole("button", { name: /Work hours/i })
    .click()
    .catch(() => {});
  const dl = page
    .waitForEvent("download", { timeout: 30_000 })
    .then(async (d) => {
      await d.saveAs(
        "/private/tmp/claude-501/-Users-jsc-Developer-timething/5a4ec1ca-5128-4361-b1f4-6096bed74752/scratchpad/live.pdf",
      );
      return "DOWNLOAD " + d.suggestedFilename();
    })
    .catch((e) => "NO DOWNLOAD " + e.message);
  await page.getByRole("button", { name: /Export PDF/i }).click();
  console.log(await dl);
});

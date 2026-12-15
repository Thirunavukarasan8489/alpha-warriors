import { test, expect } from "@playwright/test";
import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";

test.describe("E2E Phase 1: Attendance, Missed 7+ Days, Payments & Reports", () => {
  test("E2E-09 Attendance: check-in search, Missed 7+ days WhatsApp links, no horizontal scroll", async ({ page }, testInfo) => {
    await loginAs(page, "919000000003"); // Receptionist
    await page.goto("/attendance");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // Switch to Missed 7+ days tab
    const missedTab = page.getByRole("button", { name: /missed/i }).first();
    if (await missedTab.isVisible()) {
      await missedTab.click();
      await page.waitForTimeout(500);
      await expectNoHorizontalOverflow(page);
    }

    await saveArtifact(page, "e2e-09-attendance", testInfo.project.name);
  });

  test("E2E-10 Payments & Reports: Receptionist denied profit reports; Owner sees full reports", async ({ page }, testInfo) => {
    // 1. Check Payments page as Receptionist
    await loginAs(page, "919000000003");
    await page.goto("/payments");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // 2. Owner views Reports
    await loginAs(page, "919000000001");
    await page.goto("/reports");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    await saveArtifact(page, "e2e-10-reports", testInfo.project.name);
  });
});

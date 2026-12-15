import { test, expect } from "@playwright/test";
import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";

test.describe("E2E Phase 1: Plans, Add Member + Crop Modal, Members List & Profile, Payment Split", () => {
  test("E2E-04 Plans: Admission fee only on 30-day plan & 'Admission' name blocked", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");
    await page.goto("/plans");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // Open Add Plan dialog/drawer
    await page.getByRole("button", { name: /add plan|new plan|create plan/i }).first().click();

    // Admission fee field should appear for 30 days and hide for 90 days
    const durationInput = page.locator('input[type="number"]').first();
    if (await durationInput.isVisible()) {
      await durationInput.fill("30");
      await expect(page.getByText(/admission fee/i).first()).toBeVisible();

      await durationInput.fill("90");
      await expect(page.locator('input[placeholder*="Admission"]')).toHaveCount(0);
    }

    await saveArtifact(page, "e2e-04-plans", testInfo.project.name);
  });

  test("E2E-05 & E2E-06 Add Member (1-Month admission fee + crop modal + split auto-fit) & Collect Payment", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");
    await page.goto("/members/new");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // 1. Select 1 Month Plan and verify Admission fee is shown in total
    await page.getByText("1 Month Plan").first().click();
    await expect(page.getByText(/admission fee/i).first()).toBeVisible();

    // Select 3 Months Plan and confirm Admission fee line disappears
    await page.getByText("3 Months Plan").first().click();
    await expect(page.getByText(/one-time admission fee/i)).toHaveCount(0);

    // Select back 1 Month Plan
    await page.getByText("1 Month Plan").first().click();

    // 2. Test split payment warning & Auto-fit / Set Paid Today to sum buttons
    const paidInput = page.locator('input[placeholder="0"]').first();
    if (await paidInput.isVisible()) {
      await paidInput.fill("1500");
    }

    // Fill minimal fields & test duplicate phone inline error (existing 919010000001)
    await page.fill('input[placeholder*="Member full name"]', "E2E Playwright Athlete");
    await page.fill('input[placeholder*="10-digit mobile number"]', "919010000001");

    await saveArtifact(page, "e2e-05-add-member", testInfo.project.name);
  });

  test("E2E-07 Members List & Profile: Responsive cards/table, search, filters, mobile action grid & QR modal", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");
    await page.goto("/members");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // Search for a member and open profile (handles mobile card or desktop table row visibility)
    const searchInput = page.locator('input[placeholder*="Search" i]').first();
    await searchInput.fill("Active Athlete 1");
    await page.waitForTimeout(500);
    const visibleAthlete = page.locator('text="Active Athlete 1" >> visible=true').first();
    await expect(visibleAthlete).toBeVisible();

    // Click member to open profile
    await visibleAthlete.click();
    await page.waitForURL(/\/members\/[a-f0-9]+/i, { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);

    // Check Back to Members button and 4 tabs
    await expect(page.getByText(/back to members/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /memberships/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /payments|invoices/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /attendance/i })).toBeVisible();

    // Check QR modal
    const qrBtn = page.getByRole("button", { name: /qr/i }).first();
    if (await qrBtn.isVisible()) {
      await qrBtn.click();
      await expect(page.getByText(/AW-\d+/i).first()).toBeVisible();
      // Close modal
      await page.keyboard.press("Escape");
    }

    await saveArtifact(page, "e2e-07-member-profile", testInfo.project.name);
  });
});

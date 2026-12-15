import { test, expect } from "@playwright/test";
import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";

test.describe("E2E Phase 2 & Phase 3: Invoices, Reminders, Staff, Settings, Leads, POS, Payroll & Portal", () => {
  test("E2E-11, E2E-12, E2E-13, E2E-14: Invoices, Reminders, Staff, Settings & Expenses responsive checks", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");

    const routes = ["/invoices", "/reminders", "/expenses", "/staff", "/settings"];
    for (const r of routes) {
      await page.goto(r);
      await page.waitForLoadState("networkidle");
      await expectNoHorizontalOverflow(page);
    }

    // Settings must show Gym Profile & Billing Defaults (never blank)
    await expect(page.getByText(/gym profile/i).first()).toBeVisible();
    await expect(page.getByText(/billing defaults/i).first()).toBeVisible();

    await saveArtifact(page, "e2e-13-settings", testInfo.project.name);
  });

  test("E2E-15, E2E-17, E2E-18: Leads, Sales POS, Branches, Payroll & Public Member Portal", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");

    const routes = ["/leads", "/sales", "/settings/branches", "/staff/payroll"];
    for (const r of routes) {
      await page.goto(r);
      await page.waitForLoadState("networkidle");
      await expectNoHorizontalOverflow(page);
    }

    await saveArtifact(page, "e2e-17-payroll", testInfo.project.name);

    // Public Member Portal (no sign-in required!)
    await page.context().clearCookies();
    await page.goto("/portal/alpha_test_portal_token_t1m1_2026_1234567890abcdef");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
    await expect(page.getByText("Coach Mike Client A").first()).toBeVisible();

    await saveArtifact(page, "e2e-18-member-portal", testInfo.project.name);

    // Revoked / random token shows generic not-found message
    await page.goto("/portal/nonexistent_random_token_999");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/no longer valid|invalid|expired/i).first()).toBeVisible();
  });
});

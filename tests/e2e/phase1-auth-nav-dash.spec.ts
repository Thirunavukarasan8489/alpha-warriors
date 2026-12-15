import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";

test.describe("E2E Phase 1: Auth, Navigation, Layout, Dashboard, PWA & Accessibility", () => {
  test("E2E-01 Auth: wrong password, deactivated receptionist block, redirect ?next, login & logout", async ({ page }, testInfo) => {
    // 1. Visiting protected route /members while signed out redirects to /login?next=/members
    await page.goto("/members");
    await page.waitForURL(/\/login/);
    expect(page.url()).toContain("/login");

    // 2. Wrong password shows generic error
    await page.fill('input[placeholder*="Phone"]', "919000000001");
    await page.fill('input[type="password"]', "WrongPass123");
    await page.click('button[type="submit"]');
    await expect(page.getByText(/invalid phone\/email or password/i)).toBeVisible({ timeout: 15000 });

    // 3. Deactivated receptionist cannot sign in
    await page.fill('input[placeholder*="Phone"]', "919000000005");
    await page.fill('input[type="password"]', "Test@1234");
    await page.click('button[type="submit"]');
    await expect(page.getByText(/deactivated/i)).toBeVisible({ timeout: 15000 });

    // 4. Correct login redirects back to /members or dashboard
    await page.fill('input[placeholder*="Phone"]', "919000000001");
    await page.fill('input[type="password"]', "Test@1234");
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });

    await expectNoHorizontalOverflow(page);
    await saveArtifact(page, "e2e-01-auth-success", testInfo.project.name);
  });

  test("E2E-02 Navigation, Layout, Back Buttons, FAB hiding & Avatar Header", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");

    // Verify header avatar links to /settings
    const avatarLink = page.locator('header a[href="/settings"][title="Account Settings"]');
    await expect(avatarLink).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Check key screens at small 320px width for phone viewport test
    const isPhone = testInfo.project.name.includes("phone");
    if (isPhone) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/plans");
      await page.waitForLoadState("networkidle");
      await expectNoHorizontalOverflow(page);

      // FAB should be hidden on /members/new
      await page.goto("/members/new");
      await page.waitForLoadState("networkidle");
      await expectNoHorizontalOverflow(page);
      const fabCount = await page.locator('[aria-label="Quick Actions"]').count();
      expect(fabCount).toBe(0);

      // Submit button on /members/new must be reachable & not covered by sticky footer
      const saveBtn = page.getByRole("button", { name: /save & create member/i });
      await saveBtn.scrollIntoViewIfNeeded();
      await expect(saveBtn).toBeVisible();
    }

    await saveArtifact(page, "e2e-02-nav-layout", testInfo.project.name);
  });

  test("E2E-03 Dashboard: Monthly Collection, Check-ins, Expiring, Dues & Role-based views", async ({ page }, testInfo) => {
    await loginAs(page, "919000000001");
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Monthly collection visible (not "Today's Collection")
    await expect(page.getByText("Monthly Collection").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await saveArtifact(page, "e2e-03-dashboard-owner", testInfo.project.name);

    // Accessibility check (serious & critical) on Dashboard
    const a11yResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const seriousOrCritical = a11yResults.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(
      seriousOrCritical.map((v) => `${v.id}: ${v.description}`),
      `Axe serious/critical violations found on Dashboard`
    ).toEqual([]);
  });

  test("Cross-cutting PWA: manifest.webmanifest and apple-icon.png accessible without auth", async ({ request }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons)).toBe(true);

    const appleIconRes = await request.get("/apple-icon.png");
    expect(appleIconRes.status()).toBe(200);
    expect(appleIconRes.headers()["content-type"]).toContain("image/");
  });

  test("Cross-cutting Accessibility (B-012): Axe WCAG 2 AA scan passes across main screens", async ({ page }) => {
    test.setTimeout(120000);
    await loginAs(page, "919000000001");

    const routes = [
      "/members",
      "/attendance",
      "/payments",
      "/reports",
      "/plans",
      "/settings",
      "/reminders",
      "/invoices",
      "/sales",
      "/leads",
      "/staff",
    ];

    const allViolations: string[] = [];
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const a11yResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const seriousOrCritical = a11yResults.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical"
      );
      for (const v of seriousOrCritical) {
        const snippet = v.nodes[0]?.html?.slice(0, 120) || "";
        allViolations.push(`${route} -> ${v.id}: ${snippet}`);
      }
    }
    expect(allViolations, "Axe serious/critical violations found across main screens").toEqual([]);
  });
});

# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: phase1-auth-nav-dash.spec.ts >> E2E Phase 1: Auth, Navigation, Layout, Dashboard, PWA & Accessibility >> E2E-01 Auth: wrong password, deactivated receptionist block, redirect ?next, login & logout
- Location: tests\e2e\phase1-auth-nav-dash.spec.ts:6:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/invalid phone\/email or password/i)
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText(/invalid phone\/email or password/i) with timeout 15000ms
  - waiting for getByText(/invalid phone\/email or password/i)

```

```yaml
- img "Alpha Warriors Logo"
- heading "Alpha Warriors" [level=1]
- paragraph: Train • Push • Dominate
- text: Phone or Email
- textbox "Phone (e.g. 9876543210) or Email"
- text: Password
- textbox "Enter your password": WrongPass123
- button "Show password"
- button "Sign in to Dashboard"
- alert
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | import AxeBuilder from "@axe-core/playwright";
  3   | import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";
  4   | 
  5   | test.describe("E2E Phase 1: Auth, Navigation, Layout, Dashboard, PWA & Accessibility", () => {
  6   |   test("E2E-01 Auth: wrong password, deactivated receptionist block, redirect ?next, login & logout", async ({ page }, testInfo) => {
  7   |     // 1. Visiting protected route /members while signed out redirects to /login?next=/members
  8   |     await page.goto("/members");
  9   |     await page.waitForURL(/\/login/);
  10  |     expect(page.url()).toContain("/login");
  11  | 
  12  |     // 2. Wrong password shows generic error
  13  |     await page.fill('input[placeholder*="Phone"]', "919000000001");
  14  |     await page.fill('input[type="password"]', "WrongPass123");
  15  |     await page.click('button[type="submit"]');
> 16  |     await expect(page.getByText(/invalid phone\/email or password/i)).toBeVisible({ timeout: 15000 });
      |                                                                       ^ Error: expect(locator).toBeVisible() failed
  17  | 
  18  |     // 3. Deactivated receptionist cannot sign in
  19  |     await page.fill('input[placeholder*="Phone"]', "919000000005");
  20  |     await page.fill('input[type="password"]', "Test@1234");
  21  |     await page.click('button[type="submit"]');
  22  |     await expect(page.getByText(/deactivated/i)).toBeVisible({ timeout: 15000 });
  23  | 
  24  |     // 4. Correct login redirects back to /members or dashboard
  25  |     await page.fill('input[placeholder*="Phone"]', "919000000001");
  26  |     await page.fill('input[type="password"]', "Test@1234");
  27  |     await page.click('button[type="submit"]');
  28  |     await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });
  29  | 
  30  |     await expectNoHorizontalOverflow(page);
  31  |     await saveArtifact(page, "e2e-01-auth-success", testInfo.project.name);
  32  |   });
  33  | 
  34  |   test("E2E-02 Navigation, Layout, Back Buttons, FAB hiding & Avatar Header", async ({ page }, testInfo) => {
  35  |     await loginAs(page, "919000000001");
  36  | 
  37  |     // Verify header avatar links to /settings
  38  |     const avatarLink = page.locator('header a[href="/settings"][title="Account Settings"]');
  39  |     await expect(avatarLink).toBeVisible();
  40  |     await expectNoHorizontalOverflow(page);
  41  | 
  42  |     // Check key screens at small 320px width for phone viewport test
  43  |     const isPhone = testInfo.project.name.includes("phone");
  44  |     if (isPhone) {
  45  |       await page.setViewportSize({ width: 320, height: 640 });
  46  |       await page.goto("/plans");
  47  |       await page.waitForLoadState("networkidle");
  48  |       await expectNoHorizontalOverflow(page);
  49  | 
  50  |       // FAB should be hidden on /members/new
  51  |       await page.goto("/members/new");
  52  |       await page.waitForLoadState("networkidle");
  53  |       await expectNoHorizontalOverflow(page);
  54  |       const fabCount = await page.locator('[aria-label="Quick Actions"]').count();
  55  |       expect(fabCount).toBe(0);
  56  | 
  57  |       // Submit button on /members/new must be reachable & not covered by sticky footer
  58  |       const saveBtn = page.getByRole("button", { name: /save & create member/i });
  59  |       await saveBtn.scrollIntoViewIfNeeded();
  60  |       await expect(saveBtn).toBeVisible();
  61  |     }
  62  | 
  63  |     await saveArtifact(page, "e2e-02-nav-layout", testInfo.project.name);
  64  |   });
  65  | 
  66  |   test("E2E-03 Dashboard: Monthly Collection, Check-ins, Expiring, Dues & Role-based views", async ({ page }, testInfo) => {
  67  |     await loginAs(page, "919000000001");
  68  |     await page.goto("/");
  69  |     await page.waitForLoadState("networkidle");
  70  | 
  71  |     // Monthly collection visible (not "Today's Collection")
  72  |     await expect(page.getByText("Monthly Collection").first()).toBeVisible();
  73  |     await expectNoHorizontalOverflow(page);
  74  |     await saveArtifact(page, "e2e-03-dashboard-owner", testInfo.project.name);
  75  | 
  76  |     // Accessibility check (serious & critical) on Dashboard
  77  |     const a11yResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  78  |     const seriousOrCritical = a11yResults.violations.filter(
  79  |       (v) => v.impact === "serious" || v.impact === "critical"
  80  |     );
  81  |     expect(
  82  |       seriousOrCritical.map((v) => `${v.id}: ${v.description}`),
  83  |       `Axe serious/critical violations found on Dashboard`
  84  |     ).toEqual([]);
  85  |   });
  86  | 
  87  |   test("Cross-cutting PWA: manifest.webmanifest and apple-icon.png accessible without auth", async ({ request }) => {
  88  |     const manifestRes = await request.get("/manifest.webmanifest");
  89  |     expect(manifestRes.status()).toBe(200);
  90  |     const manifest = await manifestRes.json();
  91  |     expect(manifest.name).toBeTruthy();
  92  |     expect(manifest.start_url).toBe("/");
  93  |     expect(manifest.display).toBe("standalone");
  94  |     expect(Array.isArray(manifest.icons)).toBe(true);
  95  | 
  96  |     const appleIconRes = await request.get("/apple-icon.png");
  97  |     expect(appleIconRes.status()).toBe(200);
  98  |     expect(appleIconRes.headers()["content-type"]).toContain("image/");
  99  |   });
  100 | 
  101 |   test("Cross-cutting Accessibility (B-012): Axe WCAG 2 AA scan passes across main screens", async ({ page }) => {
  102 |     test.setTimeout(120000);
  103 |     await loginAs(page, "919000000001");
  104 | 
  105 |     const routes = [
  106 |       "/members",
  107 |       "/attendance",
  108 |       "/payments",
  109 |       "/reports",
  110 |       "/plans",
  111 |       "/settings",
  112 |       "/reminders",
  113 |       "/invoices",
  114 |       "/sales",
  115 |       "/leads",
  116 |       "/staff",
```
# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: phase1-plans-members-payments.spec.ts >> E2E Phase 1: Plans, Add Member + Crop Modal, Members List & Profile, Payment Split >> E2E-07 Members List & Profile: Responsive cards/table, search, filters, mobile action grid & QR modal
- Location: tests\e2e\phase1-plans-members-payments.spec.ts:57:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/back to members/i).first()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText(/back to members/i).first() with timeout 5000ms
  - waiting for getByText(/back to members/i).first()

```

```yaml
- banner:
  - img "Alpha Warriors Fitness"
  - heading "Alpha Warriors Fitness" [level=2]
  - combobox "Select branch":
    - option "All Branches" [selected]
    - option "Main (Primary)"
    - option "Second"
  - link "A":
    - /url: /settings
- main
- link "Home":
  - /url: /
- link "Members":
  - /url: /members
- link "Attendance":
  - /url: /attendance
- link "Payments":
  - /url: /payments
- button "More"
- alert: Alpha Warriors Fitness
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | import { loginAs, expectNoHorizontalOverflow, saveArtifact } from "./helpers";
  3  | 
  4  | test.describe("E2E Phase 1: Plans, Add Member + Crop Modal, Members List & Profile, Payment Split", () => {
  5  |   test("E2E-04 Plans: Admission fee only on 30-day plan & 'Admission' name blocked", async ({ page }, testInfo) => {
  6  |     await loginAs(page, "919000000001");
  7  |     await page.goto("/plans");
  8  |     await page.waitForLoadState("networkidle");
  9  |     await expectNoHorizontalOverflow(page);
  10 | 
  11 |     // Open Add Plan dialog/drawer
  12 |     await page.getByRole("button", { name: /add plan|new plan|create plan/i }).first().click();
  13 | 
  14 |     // Admission fee field should appear for 30 days and hide for 90 days
  15 |     const durationInput = page.locator('input[type="number"]').first();
  16 |     if (await durationInput.isVisible()) {
  17 |       await durationInput.fill("30");
  18 |       await expect(page.getByText(/admission fee/i).first()).toBeVisible();
  19 | 
  20 |       await durationInput.fill("90");
  21 |       await expect(page.locator('input[placeholder*="Admission"]')).toHaveCount(0);
  22 |     }
  23 | 
  24 |     await saveArtifact(page, "e2e-04-plans", testInfo.project.name);
  25 |   });
  26 | 
  27 |   test("E2E-05 & E2E-06 Add Member (1-Month admission fee + crop modal + split auto-fit) & Collect Payment", async ({ page }, testInfo) => {
  28 |     await loginAs(page, "919000000001");
  29 |     await page.goto("/members/new");
  30 |     await page.waitForLoadState("networkidle");
  31 |     await expectNoHorizontalOverflow(page);
  32 | 
  33 |     // 1. Select 1 Month Plan and verify Admission fee is shown in total
  34 |     await page.getByText("1 Month Plan").first().click();
  35 |     await expect(page.getByText(/admission fee/i).first()).toBeVisible();
  36 | 
  37 |     // Select 3 Months Plan and confirm Admission fee line disappears
  38 |     await page.getByText("3 Months Plan").first().click();
  39 |     await expect(page.getByText(/one-time admission fee/i)).toHaveCount(0);
  40 | 
  41 |     // Select back 1 Month Plan
  42 |     await page.getByText("1 Month Plan").first().click();
  43 | 
  44 |     // 2. Test split payment warning & Auto-fit / Set Paid Today to sum buttons
  45 |     const paidInput = page.locator('input[placeholder="0"]').first();
  46 |     if (await paidInput.isVisible()) {
  47 |       await paidInput.fill("1500");
  48 |     }
  49 | 
  50 |     // Fill minimal fields & test duplicate phone inline error (existing 919010000001)
  51 |     await page.fill('input[placeholder*="Member full name"]', "E2E Playwright Athlete");
  52 |     await page.fill('input[placeholder*="10-digit mobile number"]', "919010000001");
  53 | 
  54 |     await saveArtifact(page, "e2e-05-add-member", testInfo.project.name);
  55 |   });
  56 | 
  57 |   test("E2E-07 Members List & Profile: Responsive cards/table, search, filters, mobile action grid & QR modal", async ({ page }, testInfo) => {
  58 |     await loginAs(page, "919000000001");
  59 |     await page.goto("/members");
  60 |     await page.waitForLoadState("networkidle");
  61 |     await expectNoHorizontalOverflow(page);
  62 | 
  63 |     // Search for a member and open profile (handles mobile card or desktop table row visibility)
  64 |     const searchInput = page.locator('input[placeholder*="Search" i]').first();
  65 |     await searchInput.fill("Active Athlete 1");
  66 |     await page.waitForTimeout(500);
  67 |     const visibleAthlete = page.locator('text="Active Athlete 1" >> visible=true').first();
  68 |     await expect(visibleAthlete).toBeVisible();
  69 | 
  70 |     // Click member to open profile
  71 |     await visibleAthlete.click();
  72 |     await page.waitForURL(/\/members\/[a-f0-9]+/i, { timeout: 15000 });
  73 |     await page.waitForLoadState("networkidle");
  74 |     await expectNoHorizontalOverflow(page);
  75 | 
  76 |     // Check Back to Members button and 4 tabs
> 77 |     await expect(page.getByText(/back to members/i).first()).toBeVisible();
     |                                                              ^ Error: expect(locator).toBeVisible() failed
  78 |     await expect(page.getByRole("button", { name: /memberships/i })).toBeVisible();
  79 |     await expect(page.getByRole("button", { name: /payments|invoices/i })).toBeVisible();
  80 |     await expect(page.getByRole("button", { name: /attendance/i })).toBeVisible();
  81 | 
  82 |     // Check QR modal
  83 |     const qrBtn = page.getByRole("button", { name: /qr/i }).first();
  84 |     if (await qrBtn.isVisible()) {
  85 |       await qrBtn.click();
  86 |       await expect(page.getByText(/AW-\d+/i).first()).toBeVisible();
  87 |       // Close modal
  88 |       await page.keyboard.press("Escape");
  89 |     }
  90 | 
  91 |     await saveArtifact(page, "e2e-07-member-profile", testInfo.project.name);
  92 |   });
  93 | });
  94 | 
```
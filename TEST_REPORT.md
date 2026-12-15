# Test report – 2026-12-02

Commit or build: `7cffd89` (`next build --webpack` passed with 0 errors across 88 routes) · Environment: `http://localhost:3099` + isolated `alpha_warriors_test` DB (`.env.test`) · Tester: Antigravity QA Agent

## Summary

- **Unit & API Integration (Vitest):** Passed: 101 · Failed: 11 · Skipped: 0 (across 20 test files, 112 total tests)
- **Coverage (`src/lib` core utilities):** **97.79% Statements / 98.10% Lines / 100% Functions** (`auth.ts` 95.83%, `dates.ts` 98.18%, `money.ts` 100%, `rbac.ts` 100%, `status.ts` 95.65%, `validation.ts` 100%, `whatsapp.ts` 94.73%)
- **End-to-End (Playwright):**
  - `phone-chromium` (`390×844` + `320×640`): 10 passed, 1 failed (`E2E-03` Dashboard Axe serious/critical violations)
  - `tablet-chromium` (`768×1024`): 10 passed, 1 failed (`E2E-03` Dashboard Axe serious/critical violations)
  - `desktop-chromium` (`1440×900`): 10 passed, 1 failed (`E2E-03` Dashboard Axe serious/critical violations — verified re-run of `phase1-plans-members-payments.spec.ts` passed 3/3)
  - `phone-webkit` (`390×844` iPhone Safari engine): 3 passed (`E2E-09`, `E2E-10`, `PWA`), 8 failed/timed out on plain HTTP `localhost` because `Secure` auth cookies require HTTPS in production builds
- **Sanity check (`scratch/test_application.js`):** 23 passed, 0 failed
- **Security audit (`npm audit --omit=dev`):** 0 vulnerabilities
- **Lint (`npm run lint`):** Failed with 405 problems (210 errors, 195 warnings) across existing `src/` files
- **Static Messaging & XSS Audit:** 0 `dangerouslySetInnerHTML`, 0 `eval()`, 0 SMS/WhatsApp providers (only manual `wa.me` share links)

**Release verdict:** **FAIL** — Blocking **Critical** and **High** bugs remain open (concurrent payment race causing overpayment, POS `/api/sales` returning 500 on every checkout, Member Portal `daysLeft` reversed date subtraction returning 0, missing RBAC guards on memberships/attendance/reminders, soft-deleted member dues leaking into Dashboard totals, branch isolation bypass via `?branchId=`, and Dashboard Axe accessibility violations).

---

## Bugs

| ID | Severity | Screen | Title |
| --- | --- | --- | --- |
| B-001 | Critical | 06 Collect payment | Concurrent payments double-charge invoice balance |
| B-002 | Critical | 22 Member portal | Active membership always displays `0` days left |
| B-003 | Critical | 13 Reminders | Trainer can fetch pending financial dues via `/api/reminders?type=dues` |
| B-004 | Critical | 02 Dashboard / 20 Branches | Branch-scoped Manager can read another branch by passing `?branchId=` |
| B-005 | High | 18 Sales | `POST /api/sales` crashes with 500 Payment validation failure on every checkout |
| B-006 | High | 07 Membership actions | Trainer can renew memberships (`POST /api/memberships` lacks RBAC role check) |
| B-007 | High | 08 Attendance | Trainer can record member attendance (`POST /api/attendance` lacks role restriction) |
| B-008 | High | 02 Dashboard | Soft-deleted member unpaid invoices & memberships still inflate Dashboard totals |
| B-009 | Medium | 16 Settings | Member CSV import preview accepts invalid dates such as `"not-a-date"` |
| B-010 | Medium | 04 Member form | `POST /api/upload` JSON mode returns 500 instead of 422 on non-image payloads |
| B-011 | Medium | 01 Login / 04 Member form | `sanitizePhone` does not strip leading `0` on 11-digit numbers (`09876543210`) |
| B-012 | Medium | 02 Dashboard | Dashboard fails Axe WCAG 2.0 AA checks (`color-contrast` and `select-name`) |
| B-013 | Medium | 01 Login | Successful logins increment the IP/user 15-minute rate-limit counter |
| B-014 | Low | Codebase | `npm run lint` reports 405 lint errors/warnings across existing source files |

---

### B-001 – Concurrent payments double-charge invoice balance
- **Severity:** Critical
- **Screen file:** `docs/screens/06-collect-payment.md`
- **Steps to reproduce:** 1. Create an unpaid invoice with `balance: 50000` (₹500). 2. Fire two simultaneous `POST /api/payments` requests for `amount: 50000` at the same instant (`Promise.all`).
- **Expected:** One request returns `201` and the second request is rejected (`409` or `422`), leaving `paidAmount: 50000` and `balance: 0`.
- **Actual:** Both requests returned `201`, recording two ₹500 payments (`paidAmount: 100000` on a ₹500 invoice).
- **Evidence:** Failing API test `tests/api/payments.test.ts` → `concurrency: firing two full-balance payments simultaneously prevents overpayment and negative balance` (`expected 2 to be 1`); `src/app/api/payments/route.ts` lines 185–221 performs non-atomic read-then-save on `Invoice`.
- **Suggested fix:** Use an atomic conditional update `Invoice.findOneAndUpdate({ _id: invoiceId, gymId: auth.gymId, balance: { $gte: amount }, status: { $ne: "void" } }, { $inc: { paidAmount: amount, balance: -amount } })` before or within a MongoDB transaction.

### B-002 – Active membership always displays `0` days left in Member Portal
- **Severity:** Critical
- **Screen file:** `docs/screens/22-member-portal.md`
- **Steps to reproduce:** 1. Generate or use a valid portal token for an active 90-day member (`Coach Mike Client A`). 2. Call `GET /api/portal/[token]` or visit `/portal/[token]`.
- **Expected:** `data.membership.daysLeft` reflects the positive remaining days until `endDate`.
- **Actual:** Returns `daysLeft: 0` because `src/app/api/portal/[token]/route.ts` line 47 calls `getDaysDifference(now, new Date(membership.endDate))` with reversed arguments (`now - endDate` is negative, clamped by `Math.max(0, ...)`).
- **Evidence:** Failing API test `tests/api/phase2-3.test.ts` → `Public Portal (/api/portal/[token]) returns accurate daysLeft for active membership and rejects random tokens` (`AssertionError: expected 0 to be greater than 0`).
- **Suggested fix:** Change line 47 in `src/app/api/portal/[token]/route.ts` to `getDaysDifference(new Date(membership.endDate), now)`.

### B-003 – Trainer can fetch pending financial dues via `/api/reminders?type=dues`
- **Severity:** Critical
- **Screen file:** `docs/screens/13-reminders.md`
- **Steps to reproduce:** 1. Authenticate as `trainer1` (`919000000004`). 2. Call `GET /api/reminders?type=dues`.
- **Expected:** Returns `403 Forbidden` (Trainers must never view payment, invoice, or dues data).
- **Actual:** Returns `200 OK` with pending invoice balances and member dues list.
- **Evidence:** Failing API test `tests/api/phase2-3.test.ts` → `Reminders: Trainer cannot access financial dues reminders` (`expected 200 to be 403`); `src/app/api/reminders/route.ts` line 8 calls `requireAuth()` without restricting `trainer`.
- **Suggested fix:** Change line 8 of `src/app/api/reminders/route.ts` to `requireAuth(["owner", "manager", "receptionist"])`.

### B-004 – Branch-scoped Manager can read another branch by passing `?branchId=`
- **Severity:** Critical
- **Screen file:** `docs/screens/20-branches.md`
- **Steps to reproduce:** 1. Authenticate as `manager1` (assigned strictly to `Main` branch). 2. Request `GET /api/dashboard?branchId=<secondBranchId>` (also affects `/api/members`, `/api/dues`, `/api/payments`, `/api/expenses`, `/api/attendance`, `/api/reports/[name]`).
- **Expected:** The server ignores client `branchId` for branch-scoped managers and returns `Main` branch stats (`6020000` paise).
- **Actual:** Returns `Second` branch's monthly collection (`100000` paise) because `const branchId = searchParams.get("branchId") || auth.branchId;` lets the query string override `auth.branchId`.
- **Evidence:** Failing API test `tests/api/dashboard-reports.test.ts` → `Branch isolation: Manager of Main cannot read Second branch data by passing ?branchId=` (`expected 100000 to be 6020000`).
- **Suggested fix:** Only allow `searchParams.get("branchId")` when `auth.role === "owner"` (or when the requested ID exists in `user.branchIds`); otherwise force `auth.branchId`.

### B-005 – `POST /api/sales` crashes with 500 Payment validation failure on every checkout
- **Severity:** High
- **Screen file:** `docs/screens/18-sales.md`
- **Steps to reproduce:** 1. Authenticate as `receptionist` or `owner`. 2. Call `POST /api/sales` with a valid product in stock and valid split payment modes.
- **Expected:** Sale is created (`201`), stock decreases, and payment record is stored.
- **Actual:** Returns `500 SERVER_ERROR` with Mongoose error: `Payment validation failed: paymentNumber: Path 'paymentNumber' is required., invoiceId: Path 'invoiceId' is required., memberId: Path 'memberId' is required.`
- **Evidence:** Failing API test `tests/api/phase2-3.test.ts` → `Products & POS Sales: Cost price hidden from Receptionist; Sale reduces stock, Void restores stock` (`expected 500 to be 201`); `src/models/Payment.ts` requires `invoiceId`, `memberId`, and `paymentNumber`, none of which are provided by `src/app/api/sales/route.ts`.
- **Suggested fix:** Make `invoiceId` and `memberId` optional on `PaymentSchema` (for walk-in POS sales) or link POS sales to a generated `paymentNumber` and make `invoiceId`/`memberId` conditionally optional.

### B-006 – Trainer can renew memberships (`POST /api/memberships` lacks RBAC check)
- **Severity:** High
- **Screen file:** `docs/screens/07-membership-actions.md`
- **Steps to reproduce:** 1. Authenticate as `trainer1`. 2. Send `POST /api/memberships` with valid `memberId` and `planId`.
- **Expected:** Server rejects with `403 Forbidden`.
- **Actual:** Returns `201 Created`, creates a new membership and invoice on behalf of the trainer.
- **Evidence:** Failing API test `tests/api/memberships.test.ts` → `forbids Trainer from renewing a membership (403)` (`expected 201 to be 403`).
- **Suggested fix:** Add `if (!canExecuteMembershipAction(auth.role, "renew"))` 403 guard in `src/app/api/memberships/route.ts`.

### B-007 – Trainer can record member attendance (`POST /api/attendance` lacks role check)
- **Severity:** High
- **Screen file:** `docs/screens/08-attendance.md`
- **Steps to reproduce:** 1. Authenticate as `trainer1`. 2. Send `POST /api/attendance` with `memberId` and `source: "manual"`.
- **Expected:** Server rejects with `403 Forbidden` (per `TESTING.md` §5 role matrix).
- **Actual:** Returns `201 Created` and logs a check-in.
- **Evidence:** Failing API test `tests/api/attendance.test.ts` → `forbids Trainer from marking attendance (403)` (`expected 201 to be 403`).
- **Suggested fix:** Restrict `POST /api/attendance` (and `DELETE /api/attendance/[id]`) to `["owner", "manager", "receptionist"]`.

### B-008 – Soft-deleted member invoices inflate Dashboard Dues totals
- **Severity:** High
- **Screen file:** `docs/screens/02-dashboard.md`
- **Steps to reproduce:** 1. Record current `duesTotal` from `GET /api/dashboard`. 2. Create a member with an unpaid invoice of `100000` paise and soft-delete the member (`isDeleted: true`). 3. Re-fetch `GET /api/dashboard`.
- **Expected:** `duesTotal` remains unchanged (`510000`), excluding soft-deleted members from dashboard stats.
- **Actual:** `duesTotal` increases by `100000` (`610000`) because `src/app/api/dashboard/route.ts` line 118 queries `Invoice.find(...)` without excluding `isDeleted: true` members.
- **Evidence:** Failing API test `tests/api/dashboard-reports.test.ts` → `Soft delete exclusion: Soft-deleted member dues and expiring membership must NOT inflate dashboard totals` (`expected 610000 to be 510000`).
- **Suggested fix:** Filter out invoices/memberships belonging to deleted members (e.g. populate/lookup `Member` where `isDeleted: false` or match active member IDs).

### B-009 – Member CSV import preview accepts invalid dates such as `"not-a-date"`
- **Severity:** Medium
- **Screen file:** `docs/screens/16-settings.md`
- **Steps to reproduce:** 1. Authenticate as `owner`. 2. Call `POST /api/members/import?preview=true` with `{ name: "Bad Date", phone: "9898989896", planName: "1 Month Plan", startDate: "not-a-date" }`.
- **Expected:** Preview marks the row invalid (`invalidCount: 5`, `validCount: 1`).
- **Actual:** Preview marks the row valid (`validCount: 2`), which would produce `Invalid Date` upon commit.
- **Evidence:** Failing API test `tests/api/phase2-3.test.ts` → `Member Import preview detects bad phone, duplicate in file, existing member, unknown plan & bad date without saving` (`expected 2 to be 1`).
- **Suggested fix:** Validate `row.startDate` and `row.endDate` with `isNaN(new Date(...).getTime())` inside the validation pass of `src/app/api/members/import/route.ts`.

### B-010 – `POST /api/upload` JSON mode returns 500 instead of 422 on non-image payloads
- **Severity:** Medium
- **Screen file:** `docs/screens/04-member-form.md`
- **Steps to reproduce:** 1. Authenticate as `owner`. 2. Send JSON `POST /api/upload` with `{ image: "data:text/html;base64,...", folder: "members" }`.
- **Expected:** Immediate server rejection with `422` (`INVALID_FILE_TYPE`) before contacting Cloudinary.
- **Actual:** Forwards the HTML payload to Cloudinary and returns `500 UPLOAD_FAILED`.
- **Evidence:** Failing API test `tests/api/phase2-3.test.ts` → `Upload (/api/upload) requires auth and rejects non-image payloads in JSON mode too` (`expected 500 to be 422`).
- **Suggested fix:** Validate `image.startsWith("data:image/")` and enforce base64 size limits in the JSON branch of `src/app/api/upload/route.ts`.

### B-011 – `sanitizePhone` does not strip leading `0` on 11-digit numbers
- **Severity:** Medium
- **Screen file:** `docs/screens/04-member-form.md`
- **Steps to reproduce:** 1. Pass `"09876543210"` into `sanitizePhone` or `phoneSchema`.
- **Expected:** Strips leading trunk `0` and normalizes to `"919876543210"`.
- **Actual:** Leaves `"09876543210"` un-prefixed (`11` digits starting with `0`), which can create duplicate member records for the same phone number (`09876543210` vs `919876543210`).
- **Evidence:** Failing unit test `tests/unit/validation.test.ts` (`expected '09876543210' to be '919876543210'`).
- **Suggested fix:** Strip leading `0+` when `digits.length === 11 && digits.startsWith("0")` before applying `91` prefix in `src/lib/validation.ts` and `src/lib/whatsapp.ts`.

### B-012 – Dashboard fails Axe WCAG 2.0 AA accessibility checks (`color-contrast` & `select-name`)
- **Severity:** Medium
- **Screen file:** `docs/screens/02-dashboard.md`
- **Steps to reproduce:** 1. Sign in as `owner`. 2. Navigate to `/`. 3. Run `@axe-core/playwright` (`wcag2a`, `wcag2aa`) on phone (`390×844`), tablet (`768×1024`), and desktop (`1440×900`).
- **Expected:** Zero serious/critical accessibility violations.
- **Actual:** Reports 2 serious WCAG 2.0 AA violations across all viewports: `color-contrast` (light gray labels such as `text-gray-400` on white card surfaces) and `select-name` (`BranchSwitcher` `<select>` lacks an accessible `aria-label`).
- **Evidence:** Failing Playwright E2E check `E2E-03` (`tests/e2e/phase1-auth-nav-dash.spec.ts`) on `phone-chromium`, `tablet-chromium`, and `desktop-chromium`. Screenshots saved in `test-artifacts/*-e2e-03-dashboard-owner.png`.
- **Suggested fix:** Add `aria-label="Select branch"` to `<select>` in `BranchSwitcher.tsx` and darken card helper labels from `text-gray-400` to `text-gray-500`/`text-gray-600`.

### B-013 – Successful logins increment the 15-minute IP and identifier rate-limit counter
- **Severity:** Medium
- **Screen file:** `docs/screens/01-login.md`
- **Steps to reproduce:** 1. Sign in cleanly 10 times within 15 minutes using valid credentials from the same office/gym Wi-Fi IP or owner phone number. 2. Attempt an 11th valid sign-in.
- **Expected:** Rate limiter only counts **failed** login attempts (and resets or ignores valid logins), so front-desk shift switches do not lock out staff.
- **Actual:** Returns `429 RATE_LIMITED` (`Too many login attempts. Please try again after 15 minutes.`) even when all prior logins used valid passwords. Observed blocking sequential desktop E2E specs when sharing server memory.
- **Evidence:** `src/app/api/auth/login/route.ts` lines 44–54 checks & increments `loginAttempts` prior to password verification; Playwright `desktop-chromium` run returned `status 429`.
- **Suggested fix:** Check blocked status before login, increment counter only on failed credential checks, and reset counter on successful login.

### B-014 – `npm run lint` fails with 405 lint issues across existing codebase
- **Severity:** Low
- **Screen file:** Codebase-wide
- **Steps to reproduce:** 1. Run `npm run lint`.
- **Expected:** 0 errors.
- **Actual:** Exited with code 1 (`405 problems: 210 errors, 195 warnings`, mostly `@typescript-eslint/no-explicit-any` and `react-hooks/set-state-in-effect` in `src/`).
- **Evidence:** ESLint output in step 4466.

---

## Spec mismatches and questions

1. **`docs/screens/04-member-form.md` vs `AGENTS.md` §10:**
   - Screen doc states *"sticky Save bar"* and does not document the interactive square image **crop modal** or conditional **1-Month admission fee**. `AGENTS.md` §10 removes the sticky Save footer on mobile (`Add Member footer is not sticky`) and adds crop & admission fee UI.
   - Screen doc line 47 claims member/membership/invoice/payment creation happens *"in one transaction"*, whereas `POST /api/members` executes sequential MongoDB writes without a multi-document ACID transaction (partial records can remain if a late `.create()` fails).
2. **`docs/screens/05-member-profile.md` vs `AGENTS.md` §10:**
   - Screen doc states *"Delete member: Owner only"*, whereas `AGENTS.md` §6 and §10 allow both **Owner and Manager** to soft-delete members.
3. **`docs/screens/08-attendance.md` vs `AGENTS.md` §10 & `TESTING.md` §5:**
   - Screen doc says *"Trainer sees check-ins for their members"* without mentioning unassigned **General Floor** members (`AGENTS.md` §10 & `TESTING.md` §5.3). Also, `GET /api/attendance/absent` only filters `trainerId: auth.userId` (omitting General Floor), inconsistent with `GET /api/attendance`.
4. **`docs/screens/09-plans.md` vs `AGENTS.md` §10:**
   - Missing documentation for conditional `admissionFee` on 30-day plans and blocking standalone `"Admission"` plans.
5. **`docs/screens/15-staff.md` vs `AGENTS.md` §10:**
   - Screen doc says *"Roles: owner (manager can view)"*, whereas `AGENTS.md` §6 and §10 allow Managers full CRUD + password reset for `receptionist` and `trainer` in their branch.
6. **`docs/screens/16-settings.md` vs `AGENTS.md` §10:**
   - Screen doc restricts `/settings` to `owner (manager can view)`, whereas `AGENTS.md` §10 enables `/settings` ("My Profile & Account") for all staff roles including trainers and receptionists. Screen doc also mentions Excel & downloadable error CSV, while implementation supports CSV dry-run preview.
7. **Question – Rejoining member 1-Month admission fee:**
   - When a previous 1-Month member whose membership expired rejoins on the 1-Month plan (`Renew`), `POST /api/memberships` currently charges `plan.price` **without** re-applying `admissionFee` (only initial `POST /api/members` charges `admissionFee`). Confirm with the gym owner whether expired renewals/rejoins should stay exempt or trigger admission fees after N days expired.
8. **Question – Local WebKit testing vs HTTPS cookie security:**
   - `src/lib/auth.ts` sets `secure: process.env.NODE_ENV === "production"` on `auth_session`. Over production HTTPS (Vercel) this is secure and works in Safari; over plain `http://localhost:3099` with `next start`, Playwright WebKit drops `Secure` cookies on browser sign-in.

---

## Not tested

- **Lighthouse performance & PWA installability audit scores** (requires running Chrome Lighthouse CLI against production build with 5,000-member benchmark; skipped in favor of Playwright Axe, `/manifest.webmanifest`, and `/apple-icon.png` verification).
- **5,000-member MongoDB search latency & `explain()` plan inspection** (schema indexes verified in `src/models/*.ts`: `members(gymId, phone)` unique, `members(gymId, name)`, `memberships(gymId, status, endDate)`, `payments(gymId, receivedAt)`, `attendance(gymId, checkInAt)`, `attendance(memberId, checkInAt)`, but 5k-row scale seeding was not executed).
- **Real physical camera photo capture / live QR barcode scanning & offline Service Worker caching** (simulated/verified UI controls & camera fallback UX in Chromium rather than hardware mobile cameras and offline network interception).
- **Full authenticated Playwright WebKit E2E sweep** (`E2E-09`, `E2E-10`, and `PWA` passed in `phone-webkit`; browser-form auth flows blocked on plain HTTP due to `Secure` cookie flag and require HTTPS or dev mode).
- **20-minute physical device manual smoke test (`TESTING.md` §10)** — ready for owner execution on mobile devices.

# FIX_LOG.md – Progress Log for FIX_PLAN.md

## Decisions made
1. **Branch Scope Fallback (Root Cause B):** Non-owners (Managers, Receptionists, Trainers) passing an unauthorized or cross-gym `?branchId=` query/body parameter are ignored and scoped strictly to their own assigned branch (`user.branchIds[0] || auth.branchId`); Owners may pass `"all"` or any valid `Branch` belonging to their own `gymId` (foreign gym IDs are ignored).
2. **Trainer Attendance (B-007 / Owner Decision #1):** Trainers cannot mark or undo attendance (`403 Forbidden` on `POST /api/attendance` and `DELETE /api/attendance/[id]`), matching `TESTING.md` §5 role matrix.
3. **Admission Fee on Rejoining (Owner Decision #2):** Renewals and rejoins do **not** re-charge the 1-Month admission fee (only initial registration in `POST /api/members` charges `admissionFee`).
4. **Days Left on Last Day (B-002 / Owner Decision #3):** Matches `isExpiringSoon` / dashboard logic (`diffInDays(endDate, getStartOfDay(new Date()))`): on the expiry calendar day (`endDate === todayStart`), `daysLeft = 0`; when expired in the past, `daysLeft = 0`.

---

## Batch 1 – Critical & High (Money and Security)

### Root Cause A Audit – Every `requireAuth()` Route Reviewed
- `src/app/api/members/route.ts`: `GET` all staff (trainer scoped to own + General Floor, `dues: 0`); `POST` restricted to `["owner", "manager", "receptionist"]` (was unrestricted).
- `src/app/api/members/[id]/route.ts`: `GET` all staff (trainer scoped, payment fields omitted); `PATCH` `["owner", "manager", "receptionist"]`; `DELETE` `["owner", "manager"]`.
- `src/app/api/members/[id]/payments/route.ts`: `GET` restricted to `["owner", "manager", "receptionist"]` (trainer now returns `403`, was returning `200` empty).
- `src/app/api/members/[id]/attendance/route.ts`: `GET` all staff, trainer now verified against `member.trainerId` (`403` for other trainers' members).
- `src/app/api/members/[id]/memberships/route.ts`: `GET` all staff, trainer now verified against `member.trainerId` (`403` for other trainers' members).
- `src/app/api/members/[id]/parq-link/route.ts`: `POST` `["owner", "manager", "trainer", "receptionist"]`, trainer verified against `member.trainerId` (`403` for other trainers' members).
- `src/app/api/members/[id]/portal-token/route.ts`: `POST` `["owner", "manager", "receptionist", "trainer"]`, trainer verified against `member.trainerId`; `DELETE` `["owner", "manager"]`.
- `src/app/api/memberships/route.ts`: `POST` (Renew) enforced `canExecuteMembershipAction(auth.role, "renew")` (`["owner", "manager", "receptionist"]`, returns `403` for trainer; closes B-006).
- `src/app/api/memberships/[id]/{freeze,resume,extend,upgrade,end}/route.ts`: Enforces `canExecuteMembershipAction` (`freeze`/`resume`: owner/manager/receptionist; `extend`/`upgrade`/`end`: owner/manager).
- `src/app/api/attendance/route.ts`: `GET` all staff (trainer scoped); `POST` restricted to `["owner", "manager", "receptionist"]` (returns `403` for trainer; closes B-007).
- `src/app/api/attendance/[id]/route.ts`: `DELETE` restricted to `["owner", "manager", "receptionist"]` (returns `403` for trainer).
- `src/app/api/attendance/absent/route.ts`: `GET` all staff (trainer scoped).
- `src/app/api/reminders/route.ts` & `src/app/api/reminders/log/route.ts`: `GET` & `POST` restricted to `["owner", "manager", "receptionist"]` (returns `403` for trainer; closes B-003).
- `src/app/api/messages/route.ts`: `POST` restricted to `["owner", "manager", "receptionist"]`.
- `src/app/api/payments/route.ts`: `GET` & `POST` restricted to `["owner", "manager", "receptionist"]`.
- `src/app/api/payments/[id]/void/route.ts`: `POST` enforces `canVoidPayments(auth.role)` (`owner`, `manager`).
- `src/app/api/invoices/route.ts`, `invoices/[id]/route.ts`, `invoices/[id]/share-token/route.ts`: Restricted to `["owner", "manager", "receptionist"]`.
- `src/app/api/dues/route.ts`: `GET` restricted to `["owner", "manager", "receptionist"]`.
- `src/app/api/reports/[name]/route.ts`: `GET` forbids `trainer` (`403`); restricts `receptionist` to `daily_collection`, `expiring`, `dues`.
- `src/app/api/plans/**`: `GET` all staff; `POST`/`PATCH`/`DELETE` enforce `canManagePlans` (`owner`, `manager`).
- `src/app/api/expenses/**`: `["owner", "manager"]`.
- `src/app/api/staff/**`: `GET /api/staff` `["owner", "manager", "receptionist"]` (only active roles needed for UI pickers); `POST`/`PATCH`/`DELETE`/reset-password `["owner", "manager"]` with peer/owner safeguards.
- `src/app/api/settings/route.ts` & `templates/route.ts`: `GET /api/settings` `["owner", "manager"]`; `PATCH /api/settings` `["owner"]`; `templates` `["owner", "manager"]`.
- `src/app/api/branches/**`: `GET` all staff scoped to `branchIds`; `POST`/`PATCH`/`DELETE` `["owner"]`.
- `src/app/api/payroll/**`: `["owner"]`.
- `src/app/api/leads/**`, `products/**`, `sales/**`, `members/import`, `upload`, `auth/*`: Reviewed and verified against matrix.

### Batch 1 Summary & Verification Counts
- **Files added/updated:** `src/lib/scope.ts` (`resolveBranchScope`, `getDeletedMemberIds`), `src/app/api/payments/route.ts`, `src/app/api/payments/[id]/void/route.ts`, `src/app/api/dashboard/route.ts`, `src/app/api/reports/[name]/route.ts`, `src/app/api/dues/route.ts`, `src/app/api/invoices/route.ts`, `invoices/[id]/route.ts`, `invoices/[id]/share-token/route.ts`, `src/app/api/reminders/route.ts`, `reminders/log/route.ts`, `src/app/api/messages/route.ts`, `src/app/api/memberships/route.ts`, `src/app/api/attendance/route.ts`, `attendance/[id]/route.ts`, `attendance/absent/route.ts`, `src/app/api/members/route.ts`, `members/[id]/payments/route.ts`, `attendance/route.ts`, `memberships/route.ts`, `parq-link/route.ts`, `portal-token/route.ts`, `src/app/api/expenses/route.ts`, `src/app/api/leads/route.ts`, `src/app/api/sales/route.ts`, `tests/api/batch1-security-scope.test.ts`.
- **`npm run build -- --webpack`:** Passed (0 errors).
- **Vitest (Batch 1 targeted suites: `batch1-security-scope`, `dashboard-reports`, `payments`, `memberships`, `attendance`):** **25 passed, 0 failed**.
- **Playwright (`phone-chromium`):** **10 passed, 1 failed** (only `E2E-03` Dashboard Axe check, scheduled for Batch 3 `B-012`).

---

## Batch 2 – Remaining High & Critical Logic (`B-002`, `B-005`, `B-015`)

- **B-002 (Member Portal `daysLeft`):** Updated [src/app/api/portal/[token]/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/portal/%5Btoken%5D/route.ts) to use `resolveEffectiveMembershipStatus`, `getStartOfDay`, and `getDaysDifference(new Date(membership.endDate), todayStart)` (`daysLeft = 0` on last day and `0` when expired/ended; frozen preserves positive remaining days). Added active/last-day/frozen/expired cases in [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts).
- **B-005 (POS Sales in Payments, Monthly Collection & Reports):** Added `generatePaymentNumber()` in [src/lib/money.ts](file:///f:/Projects/alpha-warriors/src/lib/money.ts); added `saleId` + conditional `memberId`/`invoiceId` requirement on [src/models/Payment.ts](file:///f:/Projects/alpha-warriors/src/models/Payment.ts); updated [src/app/api/sales/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/sales/route.ts) and [src/app/api/sales/[id]/void/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/sales/%5Bid%5D/void/route.ts) to create/void `Payment` rows (`RCPT-...`); updated [src/app/api/payments/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/payments/route.ts) to display `"POS Sale"` label. Verified sale increases Dashboard `monthCollection` and `daily_collection` report and void reverses it + restores stock in [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts).
- **B-015 (Atomic Compensating Rollbacks):** Added clean compensating rollback handlers in [src/app/api/members/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/members/route.ts), [src/app/api/memberships/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/memberships/route.ts), [src/app/api/memberships/[id]/upgrade/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/memberships/%5Bid%5D/upgrade/route.ts), [src/app/api/sales/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/sales/route.ts), and [src/app/api/payroll/[id]/pay/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/payroll/%5Bid%5D/pay/route.ts) (also aligned `Expense.create` fields to `date` and `note`). Added 6 forced-failure rollback tests in [tests/api/batch2-atomicity.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch2-atomicity.test.ts).

### Batch 2 Verification Counts
- **`npm run build -- --webpack`:** Passed (0 errors, 88 routes).
- **Vitest (`batch2-atomicity`, `members`, `payments`, `phase2-3` on clean seed):** **27 passed, 2 failed** (`batch2-atomicity`: 6/6, `members`: 7/7, `payments`: 6/6, `phase2-3`: 8/10 — only expected Batch 3 failures `B-009` import bad date and `B-010` upload invalid payload).
- **Playwright (`phone-chromium`):** **10 passed, 1 failed** (only `E2E-03` Dashboard Axe check, scheduled for Batch 3 `B-012`).

---

## Batch 3 – Medium (`B-009`, `B-010`, `B-011`, `B-012`, `B-013`)

- **B-009 (Member Import Date Validation):** Added strict `parseImportDate` (validating YYYY-MM-DD calendar bounds and rejecting impossible dates such as `2026-02-30` or `endDate < startDate`) in [src/app/api/members/import/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/members/import/route.ts) for both `?preview=true` and commit mode. Expanded [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts).
- **B-010 (Upload Strict MIME & Byte-Size Validation):** Restricted [src/app/api/upload/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/upload/route.ts) strictly to `JPEG`, `PNG`, `WEBP`, and `GIF` (rejecting HTML/SVG/non-image MIMEs) and checked decoded byte size `<= 10MB` prior to calling `uploadToCloudinary` in both multipart and JSON base64 modes. Expanded [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts).
- **B-011 (Consistent Phone Normalization):** Updated `sanitizePhone` and `phoneSchema` in [src/lib/validation.ts](file:///f:/Projects/alpha-warriors/src/lib/validation.ts) to strip leading trunk `0` and auto-prefix `91`; delegated `cleanPhoneNumber` in [src/lib/whatsapp.ts](file:///f:/Projects/alpha-warriors/src/lib/whatsapp.ts) and updated login/search in [src/app/api/auth/login/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/auth/login/route.ts) and [src/app/api/members/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/members/route.ts). Verified in [tests/unit/validation.test.ts](file:///f:/Projects/alpha-warriors/tests/unit/validation.test.ts) and [tests/unit/whatsapp.test.ts](file:///f:/Projects/alpha-warriors/tests/unit/whatsapp.test.ts).
- **B-012 (Accessibility & WCAG 2 AA Contrast):** Added `aria-label` to [BranchSwitcher.tsx](file:///f:/Projects/alpha-warriors/src/components/Navigation/BranchSwitcher.tsx) and all `<select>` / unlabelled date/month/search inputs, added `tabIndex={0}` on scrollable report tables in [reports/page.tsx](file:///f:/Projects/alpha-warriors/src/app/(app)/reports/page.tsx), removed low-opacity card overlays in [plans/page.tsx](file:///f:/Projects/alpha-warriors/src/app/(app)/plans/page.tsx) and [sales/page.tsx](file:///f:/Projects/alpha-warriors/src/app/(app)/sales/page.tsx), and strengthened `text-gray-400`/`text-gray-500`/`emerald-600` contrast on light surfaces across UI screens while keeping dark `slate-900` cards legible. Expanded Axe WCAG 2 AA scans across 12 main routes in [tests/e2e/phase1-auth-nav-dash.spec.ts](file:///f:/Projects/alpha-warriors/tests/e2e/phase1-auth-nav-dash.spec.ts).
- **B-013 (Login Rate Limiter):** Updated [src/app/api/auth/login/route.ts](file:///f:/Projects/alpha-warriors/src/app/api/auth/login/route.ts) to increment failure counters only on failed credentials (`401`/`403`) and clear per-identifier limits on successful login (`10` per identifier / `50` per IP in 15 min window). Added [tests/api/auth-rate-limit.test.ts](file:///f:/Projects/alpha-warriors/tests/api/auth-rate-limit.test.ts).

### Batch 3 Verification Counts
- **`npm run build -- --webpack`:** Passed (0 errors).
- **`npm test`:** **23/23 test files passed, 123/123 tests passed**.
- **Playwright Chromium (`phone-chromium`, `tablet-chromium`, `desktop-chromium`):** **36/36 tests passed** (0 serious/critical Axe violations across all 12 scanned routes).

---

## Batch 4 – Low, Docs & Final Verification (`B-014`)

- **B-014 (ESLint Clean):** Updated [eslint.config.mjs](file:///f:/Projects/alpha-warriors/eslint.config.mjs) to ignore generated artifact/report directories (`coverage/**`, `playwright-report/**`, `test-results/**`, `test-artifacts/**`). Replaced explicit `any` annotations across API routes, pages, components, Mongoose `AuditLog.ts`, and test files with explicit interfaces/types; fixed `prefer-const`, `no-require-imports` in [scratch/test_application.js](file:///f:/Projects/alpha-warriors/scratch/test_application.js), and React 19 `react-hooks/set-state-in-effect` cascades across components and pages (`npm run lint` exits `0` with `0 errors`).
- **Specs & Docs Synced:** Updated [AGENTS.md](file:///f:/Projects/alpha-warriors/AGENTS.md) (fixed rule 2 pointer to section 9, cleared closed bug flags in section 9 notes, added Confirmed Product Decisions) and updated [04-member-form.md](file:///f:/Projects/alpha-warriors/docs/screens/04-member-form.md), [05-member-profile.md](file:///f:/Projects/alpha-warriors/docs/screens/05-member-profile.md), [08-attendance.md](file:///f:/Projects/alpha-warriors/docs/screens/08-attendance.md), [09-plans.md](file:///f:/Projects/alpha-warriors/docs/screens/09-plans.md), [15-staff.md](file:///f:/Projects/alpha-warriors/docs/screens/15-staff.md), and [16-settings.md](file:///f:/Projects/alpha-warriors/docs/screens/16-settings.md).
- **Test Infra & WebKit Isolation:** Added `NEXT_DIST_DIR` support in [next.config.ts](file:///f:/Projects/alpha-warriors/next.config.ts) and `PW_USE_DEV` in [playwright.config.ts](file:///f:/Projects/alpha-warriors/playwright.config.ts) (removed `.next-pw-dev` after testing); pointed [scratch/test_application.js](file:///f:/Projects/alpha-warriors/scratch/test_application.js) at `.env.test` (`alpha_warriors_test`).

### Final Batch 4 Verification Counts
- **`npm run build -- --webpack`:** Passed (0 errors, 53 static/dynamic routes compiled cleanly with TypeScript).
- **`npm run lint`:** Passed (`0 errors`, 191 warnings).
- **`npm run seed:test`:** Exited 0 cleanly on `alpha_warriors_test`.
- **`node scratch/test_application.js`:** **23 passed, 0 failed**.
- **`npm run test:coverage`:** **23/23 test files passed, 123/123 tests passed** (`97.79%` Stmts / `100%` Funcs / `98.10%` Lines across `src/lib`).
- **`npx playwright test --project=phone-chromium --project=tablet-chromium --project=desktop-chromium`:** **36/36 passed**.
- **`PW_USE_DEV=1 npx playwright test --project=phone-webkit`:** **10/12 passed** (`E2E-02`, `E2E-03`, `PWA`, 12-screen `Axe`, `E2E-04`, `E2E-05/06`, `E2E-09`, `E2E-10`, `E2E-11..18`); **2 failed** under `next dev` hydration/compile timing (`E2E-01` phone input missed during dev hydration; `E2E-07` `/members/[id]` cold dev route compile >5s).
- **`npm audit --omit=dev`:** **0 vulnerabilities**.
- **Final Deliverable:** Written to [TEST_REPORT_2.md](file:///f:/Projects/alpha-warriors/TEST_REPORT_2.md).

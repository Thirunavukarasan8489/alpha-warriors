# Test Report 2 – Post-Fix Verification (`FIX_PLAN.md`)

**Date:** 2026-12-03  
**Scope:** Batches 1–4 of [FIX_PLAN.md](file:///f:/Projects/alpha-warriors/FIX_PLAN.md) (`B-001` through `B-015` + Root Causes A & B), spec/docs alignment, and final verification against `alpha_warriors_test` (`.env.test`).

---

## 1. Latest Verification Runs

| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| Production Build + TypeScript | `npm run build -- --webpack` | **Passed** (`0` errors) | Compiled cleanly (`53` static/dynamic pages & API routes) |
| ESLint | `npm run lint` | **Passed** (`0` errors, `191` warnings) | Scoped via [eslint.config.mjs](file:///f:/Projects/alpha-warriors/eslint.config.mjs) ignoring generated report/coverage dirs |
| Test Database Seed | `npm run seed:test` | **Passed** (`0` exit code) | Seeded isolated `alpha_warriors_test` DB |
| Acceptance Script | `node scratch/test_application.js` | **Passed** (`23` passed, `0` failed) | Executed read-only against `.env.test` (`alpha_warriors_test`) |
| Unit + API Tests + Coverage | `npm run test:coverage` | **Passed** (`23/23` files, `123/123` tests) | `97.79%` Stmts, `100%` Funcs, `98.10%` Lines across `src/lib` |
| E2E Chromium (Phone / Tablet / Desktop) | `npx playwright test --project=phone-chromium --project=tablet-chromium --project=desktop-chromium` | **Passed** (`36/36` tests) | Production build on `http://localhost:3099`, `0` Axe serious/critical violations across 12 scanned routes |
| E2E WebKit (Phone Safari Engine) | `PW_USE_DEV=1 npx playwright test --project=phone-webkit` | **Partial** (`10/12` passed, `2` failed) | `E2E-02`, `E2E-03`, `PWA`, 12-route `Axe`, `E2E-04`, `E2E-05/06`, `E2E-09`, `E2E-10`, `E2E-11..18` passed; `E2E-01` & `E2E-07` failed due to `next dev` cold hydration/compilation timing over plain HTTP |
| Dependency Security Audit | `npm audit --omit=dev` | **Passed** (`0` vulnerabilities) | Zero production dependency advisories |

---

## 2. Bug Status Table (`B-001` – `B-015`)

| ID | Severity | Title | Status | Proving Test / Evidence |
| --- | --- | --- | --- | --- |
| **B-001** | Critical | Concurrent payments double-charge invoice balance | **Fixed** | [tests/api/payments.test.ts](file:///f:/Projects/alpha-warriors/tests/api/payments.test.ts) → `concurrency: firing two full-balance payments simultaneously prevents overpayment and negative balance` |
| **B-002** | Critical | Member Portal `daysLeft` always 0 (reversed subtraction) | **Fixed** | [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts) → `Public Portal (/api/portal/[token]) returns accurate daysLeft for active, last-day, frozen, and expired memberships and rejects random tokens` (last day = `0`, frozen preserves positive days, expired = `0`) |
| **B-003** | Critical | Trainer can fetch financial dues via `/api/reminders?type=dues` | **Fixed** | [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts) → `Reminders: Trainer cannot access financial dues reminders`; [tests/api/batch1-security-scope.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch1-security-scope.test.ts) → `Root Cause A` |
| **B-004** | Critical | Branch-scoped Manager can read another branch via `?branchId=` | **Fixed** | [tests/api/dashboard-reports.test.ts](file:///f:/Projects/alpha-warriors/tests/api/dashboard-reports.test.ts) → `Branch isolation`; [tests/api/batch1-security-scope.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch1-security-scope.test.ts) → `Root Cause B` (falls back silently to manager's assigned branch per Decision #1) |
| **B-005** | High | `POST /api/sales` crashes with 500 Payment validation failure | **Fixed** | [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts) → `Products & POS Sales: Cost price hidden from Receptionist; Sale reduces stock, Void restores stock` (creates `RCPT-...` Payment, shows in `/api/payments`, Dashboard `monthCollection`, and `daily_collection`, reverses on void) |
| **B-006** | High | Trainer can renew memberships (`POST /api/memberships`) | **Fixed** | [tests/api/memberships.test.ts](file:///f:/Projects/alpha-warriors/tests/api/memberships.test.ts) → `forbids Trainer from renewing a membership (403)` |
| **B-007** | High | Trainer can mark/undo attendance (`POST`/`DELETE /api/attendance`) | **Fixed** | [tests/api/attendance.test.ts](file:///f:/Projects/alpha-warriors/tests/api/attendance.test.ts) + [tests/api/batch1-security-scope.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch1-security-scope.test.ts) (`403` enforced per Owner Decision #1) |
| **B-008** | High | Soft-deleted member invoices/memberships inflate totals & lists | **Fixed** | [tests/api/dashboard-reports.test.ts](file:///f:/Projects/alpha-warriors/tests/api/dashboard-reports.test.ts) → `Soft delete exclusion`; [tests/api/batch1-security-scope.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch1-security-scope.test.ts) → `B-008` |
| **B-009** | Medium | Member CSV import accepts bad/impossible dates in preview | **Fixed** | [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts) → `Member Import preview detects bad phone, duplicate in file, existing member, unknown plan & bad date without saving` (rejects `"not-a-date"` and `"2026-02-30"`) |
| **B-010** | Medium | `POST /api/upload` JSON mode returns 500 on non-image payloads | **Fixed** | [tests/api/phase2-3.test.ts](file:///f:/Projects/alpha-warriors/tests/api/phase2-3.test.ts) → `Upload (/api/upload) requires auth and rejects non-image payloads in JSON mode too` (`text/html`, `image/svg+xml`, `>10MB` rejected with `422` before Cloudinary) |
| **B-011** | Medium | Inconsistent phone normalization (trunk `0` / spaces / `+91`) | **Fixed** | [tests/unit/validation.test.ts](file:///f:/Projects/alpha-warriors/tests/unit/validation.test.ts) + [tests/unit/whatsapp.test.ts](file:///f:/Projects/alpha-warriors/tests/unit/whatsapp.test.ts) + [tests/api/auth-rate-limit.test.ts](file:///f:/Projects/alpha-warriors/tests/api/auth-rate-limit.test.ts) (`09876543210`, `+91 98765-43210`, `9876543210` all normalize to `919876543210`) |
| **B-012** | Medium | Axe WCAG 2 AA violations (`color-contrast`, `select-name`, `label`, `scrollable-region-focusable`) | **Fixed** | [tests/e2e/phase1-auth-nav-dash.spec.ts](file:///f:/Projects/alpha-warriors/tests/e2e/phase1-auth-nav-dash.spec.ts) → `E2E-03 Dashboard` & `Cross-cutting Accessibility (B-012)` (`0` serious/critical violations across `/`, `/members`, `/attendance`, `/payments`, `/reports`, `/plans`, `/settings`, `/reminders`, `/invoices`, `/sales`, `/leads`, `/staff` on phone, tablet & desktop) |
| **B-013** | Medium | Login rate limiter increments on valid logins | **Fixed** | [tests/api/auth-rate-limit.test.ts](file:///f:/Projects/alpha-warriors/tests/api/auth-rate-limit.test.ts) (`12` valid logins succeed; `10` failed attempts lock out on the `11th` with `429`) |
| **B-014** | Low | `npm run lint` failed with ~210 ESLint errors | **Fixed** | `npm run lint` (`0` errors) |
| **B-015** | High | Partial multi-document writes left orphans if a downstream write failed | **Fixed** | [tests/api/batch2-atomicity.test.ts](file:///f:/Projects/alpha-warriors/tests/api/batch2-atomicity.test.ts) (`6/6` rollback tests passing across member create, renew, upgrade, POS sale, and payroll pay) |

---

## 3. Confirmed Product Decisions Logged in [FIX_LOG.md](file:///f:/Projects/alpha-warriors/FIX_LOG.md)

1. **Branch Scope Fallback (`B-004`):** Non-owners passing an unauthorized or cross-gym `?branchId=` are ignored and scoped strictly to their own assigned branch (`user.branchIds[0] || auth.branchId`). Owners may pass `"all"` or any branch belonging to their gym.
2. **Trainer Attendance (`B-007`):** Trainers cannot mark or undo attendance (`403` on `POST` / `DELETE /api/attendance`), per [AGENTS.md](file:///f:/Projects/alpha-warriors/AGENTS.md) §6.
3. **Admission Fee on Rejoining:** Renewals and rejoins do not re-charge the 1-Month admission fee (applied on new enrollment only).
4. **Days Left on Last Day (`B-002`):** Uses `getDaysDifference(endDate, getStartOfDay(now))` so the final calendar day shows `0`, expired shows `0`, and frozen preserves positive remaining days.

---

## 4. Remaining Checks Requiring Human / Live Environment Verification

These checks from [TESTING.md](file:///f:/Projects/alpha-warriors/TESTING.md) and screen checklists remain outside the automated local Chromium/Vitest suite:

1. **Phone Smoke Test on Physical Device & HTTPS (`TESTING.md` §3 Step 5 / Safari Cookie Check):** Verify real touch ergonomics (`360px`–`390px`), `wa.me` deep links launching the native WhatsApp app, and iOS Safari sign-in (`phone-webkit` E2E against HTTPS preview or production URL, since plain HTTP `localhost` requires `next dev` workaround where `E2E-01` & `E2E-07` hit dev-compilation timing).
2. **Physical Camera Flows:** End-to-end camera capture in `PhotoUploader` (`capture="user"` + `ImageCropModal`) and live QR scanner on `/attendance` (Chromium fake-camera permissions not substituted for physical camera testing).
3. **Performance & Scale (`TESTING.md` §7 / Screen 16):**
   - Lighthouse performance/PWA audit on production/preview deployment (`< 3s` cold load target).
   - `5,000`+ member directory/search latency check and `500`-row CSV import preview benchmark ([docs/screens/16-settings.md](file:///f:/Projects/alpha-warriors/docs/screens/16-settings.md) checkbox left unticked).
4. **Live MongoDB Indexes:** Run/verify index sync on production database before release so `members(gymId, phone)` unique and reporting indexes exist in production.

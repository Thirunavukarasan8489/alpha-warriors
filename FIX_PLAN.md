# FIX_PLAN.md – Fix the bugs from TEST_REPORT.md (2026-12-02)

Read `AGENTS.md`, `TESTING.md` and `TEST_REPORT.md` first. This plan turns the report into fix batches. Work through the batches **in order**, and run the full test suite after each one.

## Rules
1. Fix only what is listed here. Do not refactor unrelated code.
2. Each bug already has a failing test in the report. Make that test pass, and do not weaken or delete the test.
3. Add a new test for any fix that has none.
4. Use the test database only (`alpha_warriors_test`). Never touch live data.
5. After each batch: `npm run build -- --webpack`, `npm test`, and the Playwright suite. Report pass and fail counts in `FIX_LOG.md`.
6. Do not change a bug's severity or mark it fixed without a passing test.
7. Where a decision is marked **Owner decision**, use the default given and list it in `FIX_LOG.md` under "Decisions made".

## Root causes that repeat (fix once, not per route)

**A. Routes with no role check (B-003, B-006, B-007).** Search every file under `src/app/api` for `requireAuth()` called with no roles. Review each one against the role matrix in `TESTING.md` section 5. Fix all that are wrong, not only the three in the report. List every route you reviewed and the roles it now allows in `FIX_LOG.md`.

**B. `?branchId=` trusted from the client (B-004).** Create one helper, for example `resolveBranchScope(auth, searchParams)` in `src/lib`:
- Owner: may pass any branch of their gym, or "all".
- Manager and others: the requested `branchId` is allowed only if it is in the user's own `branchIds`. Otherwise ignore it and use the user's own branch, or return 403. Pick one behaviour and use it everywhere.
- Never allow a branch from another gym.
Use the helper in `/api/dashboard`, `/api/members`, `/api/dues`, `/api/payments`, `/api/expenses`, `/api/attendance`, `/api/reports/[name]`, and check the other list endpoints too (reminders, invoices, sales, leads, payroll).

## Batch 1 – Critical and High (money and security)

| Bug | What to do | Test that must pass |
| --- | --- | --- |
| B-001 | In `POST /api/payments`, make the balance update **atomic**: `Invoice.findOneAndUpdate({ _id, gymId, balance: { $gte: amount }, status: { $ne: "void" } }, { $inc: { paidAmount: amount, balance: -amount } })`. If it matches nothing, return 409 and create no payment. Create the `Payment` only after the update matches. If creating the payment then fails, reverse the increment. Void must reverse it the same atomic way, and a payment cannot be voided twice. | `tests/api/payments.test.ts` concurrency |
| B-003, B-006, B-007 | Root cause A. Reminders: owner, manager, receptionist. Memberships (renew, freeze, extend, upgrade, terminate): follow `07-membership-actions.md` and `AGENTS.md` (receptionist may renew, freeze and resume; extend, upgrade and terminate are owner and manager only). Attendance `POST` and `DELETE`: owner, manager, receptionist. | the three failing tests, plus a role test for each route you changed |
| B-004 | Root cause B. | `tests/api/dashboard-reports.test.ts` branch isolation, plus one for each other endpoint you changed |
| B-008 | Exclude soft-deleted members from **every** aggregate, not only the dashboard dues. Check dashboard (dues, expiring, collection, new members), dues list, payments report, reminders, reports, attendance missed list, search and portal. Prefer one shared query helper so new code cannot forget the filter. Payments and invoices of deleted members stay in the database. | the failing test, plus one for each other aggregate |

## Batch 2 – Remaining High and the Critical logic bug

| Bug | What to do | Test |
| --- | --- | --- |
| B-002 | Swap the arguments: `getDaysDifference(new Date(membership.endDate), now)`. Also add a test for the last day (should show 0 or 1, decide from the dashboard's own rule and use the same rule in both places), and for a frozen and an expired member. | `tests/api/phase2-3.test.ts` portal |
| B-005 | Do **not** simply make `invoiceId` and `memberId` optional for all payments, because that weakens the ledger for membership payments. Instead add `saleId` to `Payment`, make `invoiceId` and `memberId` required **unless** `saleId` is set (a custom validator), and generate `paymentNumber` for sale payments using the same sequence as other payments. Sale payments must count in Monthly Collection, the payments list, daily collection and reports, and void on a sale must void its payment and restore stock in one flow. | POS test, plus a test that a sale appears in the Monthly Collection and in `/api/payments` |
| B-015 (new) | **Member creation is not atomic.** The screen file says "in one transaction", but `POST /api/members` writes member, membership, invoice and payment one after another. Use a MongoDB transaction (Atlas supports it) or, if that is not possible, a clean-up step that removes everything it created when a later write fails. Also check the same for renew, upgrade, sale and payroll "mark paid". | a test that forces the last write to fail and then asserts no member, membership or invoice remains |

## Batch 3 – Medium

| Bug | What to do |
| --- | --- |
| B-009 | Validate `startDate` and `endDate` in import preview. Reject invalid, impossible (30 Feb) and far-future or far-past dates. The same validator must run on the real import. |
| B-010 | In the JSON upload branch, accept only `data:image/(jpeg\|png\|webp\|gif);base64,` and enforce a size limit **before** calling Cloudinary. Return 422 with `INVALID_FILE_TYPE`. Apply the same type and size checks to the multipart branch. |
| B-011 | Strip a leading trunk `0` in `sanitizePhone` (11 digits starting with 0) and apply the same function everywhere phone numbers are stored, searched, imported or used in `wa.me` links, so `09876543210` and `919876543210` are the same person. Check import, member form, leads, login and the unique index. Add tests for `+91`, spaces, dashes, 10, 11 and 12 digit numbers. |
| B-012 | Add `aria-label="Select branch"` to the branch switcher. Darken `text-gray-400` helper text to meet 4.5:1 contrast. Fix it **app-wide** (search for `text-gray-400` on white), then run axe on every main screen (dashboard, members, member profile, attendance, payments, reports, plans, settings, reminders, invoices, sales, leads, staff) and report any remaining serious or critical issue. |
| B-013 | Rate limit **failed** logins only: check the block before verifying the password, increment on a wrong password, reset the counter on success. Keep the per-IP and per-phone limits, and make the limit generous enough that several staff on the same gym Wi-Fi do not lock each other out (for example, count failures per phone and a higher limit per IP). |

## Batch 4 – Low and housekeeping

- **B-014 lint:** fix the 210 errors first (mostly `no-explicit-any` and `set-state-in-effect`), and leave the warnings. `npm run lint` must exit 0. Do not disable rules globally. Do this last, because it touches many files and can hide real changes.
- **Spec files:** update to match `AGENTS.md` section 10, as listed in the report's "Spec mismatches": screens 04 (crop modal, admission fee, non-sticky footer), 05 (owner **and manager** can delete members), 08 (trainer sees General Floor members too, and fix `/api/attendance/absent` to match), 09 (admission fee on 30-day plan, "Admission" plan blocked), 15 (manager manages receptionist and trainer in own branch), 16 (settings visible to all staff as "My Profile & Account", CSV import with preview).
- **`AGENTS.md`:** change rule 2 to say the status table is in **section 9** (it says section 4). Add a "Decisions" section with the answers below.
- **WebKit tests:** the 8 WebKit failures are not an app bug. Run those tests against `next dev` or behind a local HTTPS proxy, where the `Secure` cookie works. Do not remove the `Secure` flag in production.

## Owner decisions (use these defaults, tell the owner)

1. **Trainer and attendance (B-007):** default is that trainers **cannot** mark attendance, matching the role matrix. If the owner wants trainers to check in their own members, allow it only for members they can see.
2. **Admission fee on rejoining (report question 7):** default is that renewals and rejoins **do not** charge the admission fee again, as it works now. Record it in `AGENTS.md`.
3. **`daysLeft` on the last day:** use the same rule as the dashboard "days left" everywhere.

## Finish

1. Re-run everything in `TESTING.md` section 9 and write `TEST_REPORT_2.md` in the same format, with a table showing each bug as Fixed, Not fixed or Changed, with the test name.
2. Anything still failing stays open with the reason.
3. Do not call the release a PASS yourself. List what is left and let the owner decide.
4. The owner still needs to do the manual phone checks in `TESTING.md` section 10, and the Lighthouse, 5,000-member and physical camera tests that were not run.
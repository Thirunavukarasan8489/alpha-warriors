# TESTING.md – How to test the Alpha Warriors gym management web app

This file tells a testing agent (Google Antigravity or any coding agent) how to test the app end to end. Read `AGENTS.md` first, especially sections 6 and 10. They hold the rules, roles, status logic and every change made since the screen files were written. Each screen's behaviour and "Done when" checklist is in `docs/screens/`.

**Where the files disagree:** `AGENTS.md` section 10 is newer than the screen files. If a screen file and `AGENTS.md` disagree, test against `AGENTS.md` and list the screen file under "Spec mismatches" in the report.

**Your job:** find bugs, do not fix them silently. Run the tests, record every failure in `TEST_REPORT.md` (format in section 12), and only change application code when a section below says to. Test code, test data and the report are yours to write.

**Out of scope for this run:** deployment, custom domain, the optional nightly cron job, online payment gateway, biometric devices, automated WhatsApp or SMS, and AI workouts. They are planned for later. Do not report them as missing.

---

## 0. About the earlier acceptance script

`scratch/test_application.js` (23 checks) only confirms that seeded data and settings exist in the database. It is a **data sanity check**, not the test plan. Keep it as step one, but it does not count towards the pass criteria in section 11.

Rules that apply to every test you write:
- A test must **fail** if it has no data to check. "Collection exists" or "0 rows, ready" is not a pass.
- A permission test must call the **API** as that role and see the 403. Reading the user's role from the database is not a permission test.
- Prove a feature by its **result** (a number, a status, a response code), not by a setting being present.

## 1. Ground rules

1. Never test against production data. Use a separate MongoDB database (for example `alpha_warriors_test`) and a separate `.env.test`. Check the connection string before running anything that writes or wipes data.
2. Never send a real message. The app has no automatic messaging. Verify that by checking that no code calls a WhatsApp or SMS provider. "Share" only opens a `wa.me` link, so assert the link and do not follow it.
3. Use a separate Cloudinary folder or test account for upload tests, and delete the uploaded test files at the end.
4. Money is stored as integer paise. Any floating-point result or rounding drift is a bug.
5. Every database query must be limited to the signed-in user's `gymId`. Any cross-gym data leak is a **Critical** bug.
6. Do not rewrite or delete the screen files. The only change you may make to them is ticking or unticking the "Done when" checkboxes (section 12). Do not edit `AGENTS.md` except the status notes in section 9.
7. If you are unsure whether behaviour is a bug or a decision, report it as a **Question**, not a bug.

## 2. Setup

```bash
cp .env.example .env.test     # MONGODB_URI -> TEST database, JWT_SECRET -> any test value, Cloudinary test keys
npm install
npm run build -- --webpack    # the project is verified with: next build --webpack. Must pass with 0 errors
npm run lint
npm run dev                   # http://localhost:3000
```

Install test tools if missing:

```bash
npm i -D vitest @vitest/coverage-v8 mongodb-memory-server supertest
npm i -D @playwright/test @axe-core/playwright && npx playwright install chromium webkit
```

Add scripts to `package.json` if missing: `test` (Vitest), `test:e2e` (Playwright), `seed:test` (section 3).

## 3. Test data (seed script)

Create `scripts/seed-test.ts` that wipes the **test** database and creates the data below with fixed values, so tests are repeatable. All dates are relative to "today" (Asia/Kolkata), so the data stays valid whenever the tests run.

**Gyms:** `Alpha Warriors Fitness` (Gym A, branches `Main` and `Second`, GST 18%, invoice prefix `INV-`, member prefix `AW-`, expiring soon = 7 days) and `Other Gym` (Gym B, one branch). Gym B exists only to prove isolation.

**Users (password for all: `Test@1234`):**

| Gym | Phone | Role | Branches |
| --- | --- | --- | --- |
| A | 919000000001 | owner | all |
| A | 919000000002 | manager | Main |
| A | 919000000006 | manager (second, peer) | Main |
| A | 919000000003 | receptionist | Main |
| A | 919000000004 | trainer | Main |
| A | 919000000007 | trainer (second) | Main |
| A | 919000000005 | receptionist (deactivated) | Main |
| B | 919100000001 | owner | its branch |

**Plans (Gym A):** 1 Day, 1 Week, **1 Month (30 days, ₹1,000, admission fee ₹1,200)**, 3 Months (₹2,700), 6 Months, 1 Year (₹9,000), tax 18%. The 3 Months plan has a session quota of 10. One inactive plan "Old Plan".

**Members (Gym A, Main), about 40, covering every state:**
- 10 active (end date more than 7 days away), 5 expiring (within 7 days), 5 expired (ended 1 to 60 days ago), 3 frozen, 2 ended, 3 with no plan
- 5 with dues (partly paid invoices, balances from ₹100 to ₹2,000)
- 2 assigned to trainer 1, 2 assigned to trainer 2, 4 unassigned ("General Floor")
- 1 member on the `Second` branch
- 1 member whose phone has no country code, 1 with no WhatsApp number, 1 with a Tamil name and an apostrophe in the name
- 1 member created on the 1-Month plan **with** the admission fee, one on 3 Months **without**

**Gym B:** 3 members, 1 plan, 1 payment, 1 invoice, to test isolation.

**Other data:** attendance for today and the last 14 days (some members missing for 8+ days), 5 products (one at low stock, one at zero), 3 leads (one overdue follow-up), expenses in this and last month, one staff payroll month, one workout plan, one diet plan, one PAR-Q, one portal token.

## 4. Layer 1 – Unit tests (Vitest)

Put them in `src/**/__tests__` or `tests/unit`. Target 90%+ coverage of `src/lib`.

**`lib/money`**
- Rupees to paise and back with no float error (`19.99`, `0.1 + 0.2`).
- Indian grouping: `100000` paise shows `₹1,000`, and `10000000` shows `₹1,00,000`.
- GST: 18% of ₹1,000 is ₹180 and totals add exactly. Test odd amounts such as ₹333.

**`lib/dates`**
- End date = start + plan days for 1, 7, 30, 90, 180 and 365, including month-end and leap-year starts.
- A time at 23:30 UTC on one day is already the next day in Asia/Kolkata. "Today" must be computed in IST.
- `getStartOfMonth()`: the month start in IST converted to UTC. Test on the 1st of the month at 00:10 IST (which is still the previous day in UTC), on the last day at 23:50 IST, and across December to January.

**`lib/status`** (the single source of truth)
- Active, expiring, expired, frozen, ended and no plan, from the rules in `AGENTS.md` section 6.
- Boundary cases: end date is today, yesterday, tomorrow, and exactly N days away (N = "expiring soon" setting).
- An `active` membership with a past end date reads as expired without any job running.
- A member with several memberships takes the status of the latest one.

**`lib/whatsapp`**
- `buildShareLink` returns `https://wa.me/<digits>?text=<encoded>`.
- Strips `+`, spaces and dashes. Encodes `&`, `#`, newlines, ₹ and Tamil text correctly.
- Empty or invalid number returns an error value and not a broken link.

**`lib/rbac`** – table test of every role against every action (section 5 has the full matrix).

**Pricing and admission fee**
- 1-Month plan: total = plan price + admission fee − discount. All other plans: plan price − discount, never an admission fee.
- Discount equal to the total, greater than the total, and negative are handled (rejected or capped, as the app decides, but never a negative invoice).
- Tax is calculated on the right base (decide from the code, then check the invoice shows the same figure as the screen).

**Membership actions** (`07-membership-actions.md`)
- Renew: new start is the day after the old end, or today when already expired. `renewedFromId` is set.
- Freeze then resume after N days: end date moves later by exactly N days.
- Extend: adds days, requires a reason.
- Upgrade: credit = price paid ÷ total days × days left, checked on the first day, the middle and the last day, and with a discount. The result is never negative.
- Terminate: status `ended`, end date is today.

**Payments**
- Split rows must sum exactly to the amount. The auto-fit and auto-fill buttons produce a sum that equals the target.
- Amount larger than the balance is rejected. Balance never goes below zero.
- Void restores the balance and writes an `auditLog` row. A voided payment cannot be voided twice.

**Reminders:** template placeholders `{name}`, `{plan}`, `{endDate}`, `{amount}`, `{gym}` are filled correctly, and day-offset windows include the right members.

**Import:** valid row, bad phone, duplicate phone inside the file, duplicate of an existing member, unknown plan, bad date. The preview reports each one and saves nothing.

**Tokens:** every new invoice gets a unique `shareToken` (random hex, no collisions in 1,000 inserts). Portal and PAR-Q tokens cannot be guessed (length and randomness) and revoked tokens stop working.

## 5. Layer 2 – API tests (Vitest + supertest, or against `npm run dev`)

For **every** Route Handler under `src/app/api`:

1. **Auth:** no cookie returns 401. A tampered or expired token returns 401. A deactivated user is blocked on their next request.
2. **Role matrix:** call each endpoint as each role. Denied actions must return 403 **from the server**, even if the UI hides the button. Use this table (from `AGENTS.md`):

| Action | Owner | Manager | Receptionist | Trainer |
| --- | --- | --- | --- | --- |
| Add and edit members | yes | yes | yes | **no** |
| Delete (soft) members | yes | yes | **no** | **no** |
| Create and edit staff | all roles | receptionist and trainer in own branch only | no | no |
| Delete staff | yes (not self) | receptionist and trainer in own branch only | no | no |
| Reset staff password | yes | receptionist and trainer in own branch only | no | no |
| Create or edit an owner or another manager | no (cannot delete or deactivate self) | **no** | no | no |
| Collect payment, renew, mark attendance, share reminders, sell products | yes | yes | yes | no |
| Void payment | yes | yes | **no** | no |
| Change plans | yes | yes | **no** | no |
| Profit and revenue reports, expenses | yes | yes | **no** | no |
| Gym settings (profile, billing defaults, templates, import) | yes | view only or no (follow `AGENTS.md`, report any doubt) | no | no |
| Own profile (`/api/auth/me` GET and PATCH) | yes | yes | yes | yes |

3. **Trainer scope:** a trainer sees members assigned to them **and unassigned "General Floor" members**, and never members assigned to another trainer. Check list, profile, search, attendance and training endpoints, not just the screen. A trainer must receive **no payment, invoice or dues data** in any response. (This replaces the older "assigned members only" rule.)
4. **Tenancy:** sign in as Gym A and request Gym B ids (members, payments, invoices, plans, products, uploads). Expect 404 or 403 and no data. Try `gymId` and `branchId` values in the body or query string. The server must ignore them.
5. **Branch scope:** a manager of `Main` must not read `Second` data, even with `?branchId=`.
6. **Validation:** missing fields, wrong types, negative amounts, huge strings and `$ne` style objects (NoSQL injection) return 422 and never 500.
7. **Idempotency and double submit:** send the same payment or member request twice. Only one record is created.
8. **Concurrency:** fire two payments at once for one invoice whose balance fits only one. The balance must not go negative.
9. **Pagination and search:** page size limit, `search` by name, phone and member code, empty results.
10. **Soft delete:** a deleted member (`isDeleted`) is missing from lists, search, reports and the dashboard, but their invoices, payments and audit rows remain. Deleting writes an `AuditLog` entry.
11. **Audit trail:** each security-sensitive action (void, delete member, delete staff, reset password, role change, upgrade, terminate) writes one `AuditLog` row with who, what and when.

**Specific endpoints to cover carefully**
- `POST /api/auth/login` (rate limit, same error for wrong user and wrong password), `POST /api/auth/register`, `GET` and `PATCH /api/auth/me`.
- `POST /api/members` (atomic: member, membership, invoice and payment all created or none; duplicate phone returns 409; itemised invoice lines for plan and admission fee), `DELETE /api/members/[id]`.
- `DELETE /api/staff/[id]` and `POST /api/staff/[id]/reset-password` (the hierarchy rules above).
- `POST /api/plans` (a plan named "Admission" is rejected; admission fee only accepted on the 30-day plan).
- `POST /api/payments`, void, `GET /api/dashboard`, `GET /api/reports/*`, import with and without preview.
- `POST /api/upload`: requires sign-in, accepts multipart and base64 data URI, rejects non-images, over-size files and scripts disguised as images, and stores in `alpha-warriors/{gymId}/<type>` of the caller's own gym only. A user must not be able to upload into another gym's folder.
- Public pages: `GET /i/[token]`, `/portal/[token]`, `/parq/[token]`: valid, revoked and random tokens, and the same generic response for unknown and revoked.

**Settings robustness:** `GET /api/settings` and `GET /api/auth/me` fill in defaults when the gym record is incomplete. Test that:
- a read never creates a second gym, never writes into another gym's record, and never changes saved values;
- calling it 10 times at once creates no duplicates;
- if the gym record is missing for a valid session, the response is a clear error or a documented safe default, and the report states which one happened.

**Number checks (most likely source of silent bugs):** after the seed, assert that
- the **Monthly Collection** card equals the sum of non-void payments in the IST month, including a payment made at 00:05 IST on the 1st;
- dues, expiring count and check-ins on the dashboard equal the lists they open;
- every report total equals the list it drills down to;
- invoice `totalAmount`, `paidAmount` and `balance` agree with the sum of payments for every invoice in the seed.

## 6. Layer 3 – End-to-end tests (Playwright, or the Antigravity browser agent)

Run every flow below on **three viewports**: phone `390×844`, tablet `768×1024`, desktop `1440×900`. Use Chromium for all, and WebKit for the phone viewport (iPhone Safari behaviour). Also run the key flows once at `360×740` and `320×640`. Take a screenshot at the end of each flow and save it to `test-artifacts/`.

Sign in using the seed users. The screen file is in brackets.

### E2E-01 Auth `[01-login]`
1. Wrong password shows one generic error. After repeated wrong tries the app rate-limits.
2. Correct login lands on the dashboard. Visiting `/members` signed out redirects to `/login?next=/members` and returns there after sign in.
3. The deactivated receptionist cannot sign in.
4. Register a new gym. It creates one branch and one owner, and the dashboard shows the first-run state.
5. Sign out clears access, and the back button does not show protected pages.

### E2E-02 Navigation and layout `[AGENTS.md sections 4 and 10]`
1. Phone bottom tabs and the More drawer show the right items for each role. The trainer's bottom navigation includes Settings. Manager and receptionist have Settings in More and in the desktop sidebar.
2. A back button (arrow) works on Plans, Expenses, Invoices, Reminders, Reports, Sales, Leads, Staff, Settings, member profile (labelled "Back to Members") and every form and detail page, on phone widths.
3. The floating plus button offers Add member, Collect payment, Mark attendance, and is **hidden** on `/staff/new`, `/members/new`, edit pages and training pages. It never blocks taps on buttons underneath.
4. Form submit buttons are full width on phone. The Add Member footer is **not sticky** and never covers the plan selection or inputs.
5. Header and sidebar avatar shows the user's photo or initial. Clicking it opens Settings. Changing the photo updates the header at once without a refresh.

### E2E-03 Dashboard `[02-dashboard]`
1. Each card's number equals the list opened when tapped: **Monthly Collection**, check-ins, expiring, dues.
2. Receptionist sees no revenue chart. Trainer sees only his own part.
3. A gym with no data shows a clean empty state and no broken charts.
4. Loads with skeletons first, and in one request.

### E2E-04 Plans and admission fee `[09-plans]`
1. Owner and manager create, edit and deactivate plans. Receptionist and trainer cannot (server also returns 403).
2. Setting duration to 30 days shows the **Admission Fee (₹)** field. Other durations hide it.
3. Creating a plan named "Admission" is blocked in the UI and the API. An existing plan with that name does not appear in the plan picker.
4. A deactivated plan is missing from pickers but still shows on old memberships. Changing a price never changes memberships already sold.
5. Delete is blocked when the plan has been used.

### E2E-05 Add member `[04-member-form]`
1. Create a member on **1 Month**: the total shows plan + admission fee − discount. On any other plan it shows the plan price only. The invoice has two line items (membership and admission fee) for 1 Month.
2. Take a first payment split across cash and UPI. The profile shows the right end date, invoice and dues.
3. Duplicate phone shows an inline error with a link to the existing member (and the server returns 409).
4. Phone without country code is rejected or fixed, per the app's rule.
5. Trainer selector works. The profile shows the coach or "Unassigned (General Floor)".
6. Photo: choose a file, the **crop modal** opens, pan, zoom (slider, wheel, pinch where possible), rotate, reset, "Crop & Upload" and "Use Full Image" all work. The result is a square 800×800 JPEG uploaded to the gym's `members` folder. Cancel leaves the old photo.
7. Edit changes details only and never memberships.

### E2E-06 Payment split `[06-collect-payment]`
1. Pay part of an invoice. The balance and the dashboard dues update.
2. Split rows that do not add up show a message with the buttons: **Auto-fit**, **Auto-fill remaining**, **Set Paid Today to sum**. Each button gives a correct total and keeps the other split rows.
3. Amount above the balance is blocked.
4. Double-click on Save creates one payment and the button shows a spinner while saving.
5. Share receipt opens a `wa.me` link with the member's number and the receipt text. Assert the URL, do not open WhatsApp.
6. Void (owner and manager) restores the balance. Receptionist cannot void.

### E2E-07 Members list and profile `[03] [05]`
1. Search by name, phone and member code. Each filter chip matches the status rules, and chips combine with search. The URL (for example `?status=expiring`) survives a reload and opens from the dashboard card.
2. Phone shows cards and desktop above 900 px shows a table. Delete buttons appear on both layouts.
3. Trainer lists show his own and General Floor members only.
4. Profile: header status, plan, days left and dues are correct. Four tabs load (Memberships, Invoices, Attendance, Notes). The **QR modal** shows the member's code.
5. The mobile action grid is two rows (Renew and Collect Payment, then Training and the ⋮ menu). The menu closes on a tap outside and is not cut off at 320 px.
6. Delete member (owner and manager) asks for confirmation, shows a spinner, and soft-deletes. The receptionist sees no delete option and the API refuses.

### E2E-08 Membership actions `[07]`
1. Renew an active member and an expired member, then check the new start dates.
2. Freeze and resume: the end date moves by the frozen days.
3. Extend, upgrade, terminate. Check the upgrade price breakdown on the first, middle and last day.
4. The history tab lists every change, and `AuditLog` has an entry for each.

### E2E-09 Attendance `[08]`
1. Check in by search and by the **QR scanner modal** (use a test QR image or call the scan handler with a member code). Cancelled or denied camera permission shows a helpful message.
2. Expired member: warning with a Renew link. Dues: warning with a Collect link. Frozen: confirmation.
3. A second check-in on the same day asks for confirmation. Undo works within 10 minutes for the receptionist.
4. The Missed 7+ days tab matches members not seen for 7+ days, with WhatsApp links that carry a filled message. The dashboard check-ins count matches.

### E2E-10 Payments, dues and reports `[10] [11]`
1. Totals equal the sum of non-void rows and the mode breakdown adds up. Date filters include the boundary days.
2. The dues total equals the dashboard dues card. Collect and the WhatsApp reminder work from a row.
3. Every report's total equals its drill-down list. Receptionist cannot open profit and revenue reports (API returns 403).
4. CSV export opens correctly in a spreadsheet, with correct amounts and Indian date format in IST.

### E2E-11 Invoices and public receipts `[12]`
1. Invoice numbers are sequential with the prefix `INV-` and never repeat, including when two are created at once.
2. The print view and the on-screen invoice show the same totals and tax, and the admission fee line.
3. `/i/[token]` shows that one invoice and nothing else, with no sign-in. Revoking the token breaks the old link.
4. An invoice cannot be edited after creation.

### E2E-12 Reminders `[13]`
1. The three tabs (Expiring, Expired, Dues) list the right members for the day windows.
2. Share builds a `wa.me` link with the filled template and writes a `Message` row. The row then shows as reminded. **Next member** mode moves to the next row.
3. A member with no WhatsApp number or a bad number shows a warning instead of a broken link.
4. Confirm that **no request leaves the server to any messaging provider**.

### E2E-13 Staff and settings `[15] [16]`
1. Owner creates a manager, receptionist and trainer. A manager creates only receptionist and trainer, and cannot see the option to create an owner or manager (and the API refuses if forced).
2. The one-time password is shown once, **Share** opens WhatsApp with the sign-in details, and the password is not shown again after closing the dialog.
3. Reset password gives a new one-time password and the old one stops working. Deactivate signs the user out on the next request. The owner cannot delete or deactivate himself. A manager cannot touch another manager or the owner.
4. Deleting staff asks for confirmation and writes an audit row.
5. Settings: owner edits gym profile, GSTIN, billing prefixes, alert windows and templates. Changing the invoice prefix does not renumber old invoices. Trainer, manager and receptionist see "My Profile & Account" (name, email, photo, password, sign out) and not the owner-only sections.
6. The gym logo uploaded in Settings appears on invoices, the receipt page and the member pass.
7. CSV import: a 500-row file previews in a few seconds, reports every bad row, and importing twice never duplicates a phone. Blank Settings page never appears (the self-healing fallback shows defaults).

### E2E-14 Expenses `[14]`
Add, edit and soft delete. Month picker and category pills work. The month total equals the report. Owner and manager only.

### E2E-15 Leads and sales `[17] [18]`
- Leads: add, move status, overdue follow-ups first, convert to a member (prefilled form, lead becomes Won, link to the new member).
- Sales: cart, member or guest, split payments, receipt. Stock goes down on sale and never below zero. Low-stock badge shows. Void restores stock and voids the payment. Receptionist cannot see cost price in the UI or the API response.

### E2E-16 Training and PAR-Q `[19]`
- Workout and diet plans: save a new version, old versions kept, share by WhatsApp.
- PT sessions reduce the plan quota (10 sessions: after logging 3, shows 7 left, and logging past 0 is blocked).
- PAR-Q at `/parq/[token]`: submit once. Any "yes" shows the medical advisory. It cannot be edited after submission and a revoked or random token shows the generic message.
- A trainer sees training only for his own and General Floor members.

### E2E-17 Branches and payroll `[20] [21]`
- Branches: header switcher keeps the choice, "All branches" totals equal the sum of branches, and a manager of one branch cannot read another by changing the request.
- Payroll: net = base + commission − deductions − leave. Marking paid creates exactly one salary expense and locks the row. A paid row cannot be edited. Running it twice for the same month does not duplicate rows.

### E2E-18 Member portal `[22]`
- A valid link shows only that member's plan, days left, QR, invoices, workout and diet. Nothing about other members, staff notes or audit data.
- A revoked or random token shows the same generic message. Works on a low-end phone and slow connection.

## 7. Cross-cutting checks

**Security**
- Cookies are `httpOnly`, `secure` (on https) and `SameSite=Lax`.
- No passwords, hashes, tokens or stack traces in any API response. Public pages leak nothing but their one record.
- `<script>` and HTML in names, notes, templates and product names are escaped everywhere, including the print view and the public pages.
- Rate limits on login and on token pages. Uploads reject non-image files and oversize files.
- Run `npm audit --omit=dev` and list high and critical findings.

**Responsive and usability (320, 360, 390 px wide)**
- No horizontal scroll on any screen. Tap targets at least 44 px.
- Forms stay usable with the keyboard open and the Save button is reachable.
- Lists switch from cards to tables at 900 px.
- Three taps or fewer from a member profile to renew, collect payment or mark attendance.

**Accessibility:** run axe (`@axe-core/playwright`) on every main screen. Report serious and critical issues. Status is shown with colour **and** a word.

**PWA (check against the local or preview URL, no production deployment needed)**
- `/manifest.webmanifest` loads without signing in and has name, `start_url`, `display: standalone` and icons including 192, 512 and maskable.
- `/apple-touch-icon.png` (180×180) loads without signing in, is not redirected to `/login`, is not transparent, and the `<link rel="apple-touch-icon">` tag is in the page source.
- Lighthouse installability has no failing items.
- Offline: an offline page appears, and cached member or payment data is not shown.
- After closing and reopening the installed app (WebKit as the closest test), the user stays signed in.

**Performance (run locally against the production build: `next build --webpack` then `next start`)**
- Members search stays under about 500 ms with 5,000 seeded members.
- Dashboard loads with one API request.
- Lighthouse mobile performance above 80 for login and dashboard. Report the numbers.

**Data integrity**
- Force an error after the member is saved. Nothing partial must remain (no member without an invoice).
- Compare the `explain()` output of the members search, expiring and dues queries and confirm they use the indexes in `AGENTS.md` section 7.

## 8. Edge cases to try by hand or in code

- Tamil text, emoji, apostrophes and very long strings in names, notes and templates.
- Phone numbers with `+91`, spaces, dashes and leading zeros.
- Leap day, month end, year end, and a time around midnight IST (both the 1st of the month and the last day).
- A membership that ends today, and one that ended at the start of today.
- A plan price of ₹0, a discount equal to the price, a discount greater than the price.
- A member who rejoins after a 1-Month plan ended: does the admission fee apply again? (The rule is not defined. Report what the app does as a **Question**.)
- A member with 50+ memberships and 500+ attendance rows (profile still fast).
- Two staff editing the same member at once.
- Browser back, refresh and double-tap on every form submit.
- Slow network (throttle to Slow 3G) and a request that fails halfway, including a failed Cloudinary upload.
- Camera denied for photo capture and for the QR scanner.

## 9. Running everything

```bash
npm run build -- --webpack && npm run lint
npm run seed:test
node scratch/test_application.js     # data sanity only (section 0)
npm test -- --coverage               # unit and API
npx playwright test                  # end to end, all viewports
npx playwright show-report
npm audit --omit=dev
```

When all is finished, update the "Notes" column of the status table in `AGENTS.md` section 9 only for screens that have open bugs (for example "Open bugs: B-003, B-007"). Do not change a status from Done without telling the owner.

## 10. Manual smoke test for the owner (about 20 minutes, on your phone)

Do this yourself after the automated run. Use a test gym, not live data.

1. Sign in as owner. The dashboard opens and Monthly Collection shows a number.
2. Add a member on the **1 Month** plan with a photo from the camera. Crop it. Check the total includes the admission fee. Pay half in cash and half by UPI.
3. Open the member's profile. Check the QR, the invoice and the dues. Tap Collect Payment and pay the rest.
4. Share the receipt. WhatsApp should open with the message ready (do not send).
5. Go to Attendance and check the member in. Check in again and see the warning. Undo it.
6. Renew the member, then freeze and resume. Check the dates.
7. Sign in as a receptionist (second browser or private tab). Try to void a payment and open Reports and Staff. You should be blocked.
8. Sign in as a trainer. You should see your members and General Floor members, and no payment figures.
9. Open an invoice's public link in a private tab with no sign-in.
10. Switch the phone to a small width and check that nothing scrolls sideways and every back button works.
11. Install to the home screen on Android and on iPhone. Check the icon is sharp.

Write anything odd in a note with the screen name and what you pressed.

## 11. Pass criteria for release

- Build, lint and all unit and API tests pass. Coverage of `src/lib` is at least 90%.
- Zero **Critical** or **High** open bugs. Critical means a data leak across gyms, wrong money, a permission bypass, or data loss.
- All E2E flows for Phase 1 and 2 pass on phone and desktop. Phase 3 flows pass or have bugs in the report.
- No test passes vacuously (section 0).
- No automatic message is sent anywhere.

## 12. Reporting – write `TEST_REPORT.md`

Use this structure:

```markdown
# Test report – <date>
Commit or build: <id> · Environment: <local / preview URL> · Tester: <agent name>

## Summary
Passed: X · Failed: Y · Skipped: Z · Coverage (src/lib): N%
Release verdict: PASS / FAIL, with a one-line reason.

## Bugs
| ID | Severity | Screen | Title |
| --- | --- | --- | --- |
| B-001 | Critical | 05 Member profile | Trainer receives payment data in API response |

### B-001 – <title>
- Severity: Critical / High / Medium / Low
- Screen file: docs/screens/05-member-profile.md
- Steps to reproduce: 1... 2... 3...
- Expected: ...
- Actual: ...
- Evidence: screenshot path, failing test name, API response
- Suggested fix (optional): ...

## Spec mismatches and questions
<where a screen file and AGENTS.md disagree, or the spec is unclear>

## Not tested
<anything skipped and why>
```

Severity guide: **Critical** = cross-gym data leak, wrong money, permission bypass, data loss. **High** = a main flow is broken. **Medium** = wrong behaviour with a workaround. **Low** = cosmetic.

After the report, tick or untick the "Done when" boxes in each screen file for the screens you tested.
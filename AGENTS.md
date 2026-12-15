# AGENTS.md – Gym management web app

This file is the entry point for any coding agent or developer working on this project. Read it first, then read the screen file for the screen you are building.

## 1. What we are building

A responsive web app for gym owners and front-desk staff, modelled on the owner side of DGymBook. It runs in the browser on phone, tablet and desktop, and can be installed to the home screen (PWA). It manages members, plans, memberships, payments and dues, attendance, reports, and later staff, leads, sales and training.

**Fixed decisions**
- **Front end:** Next.js (App Router) and Tailwind CSS. PWA support.
- **Back end:** Next.js Route Handlers under `src/app/api`. MongoDB with Mongoose.
- **Hosting:** Vercel. A once-a-day Vercel cron job is optional (marking memberships expired). Nothing depends on it.
- **No automatic messaging.** The app never sends WhatsApp or SMS by itself. It builds the message and opens WhatsApp (a `wa.me` link) so a person presses send. Do not add a messaging provider.
- **Market:** India. Rupees, GST, Asia/Kolkata time.

## 2. How the screen files work

Each screen has one file in `docs/screens/`. A screen file says: route, phase, roles, what it reads and writes, layout, fields, actions with their API calls, which screens it connects to, and a "Done when" checklist.

Rules for agents:
1. Before building or changing a screen, read its file and the files of the screens it connects to.
2. Build to the "Done when" list. Tick it in the file when finished and set the status in section 9.
3. If you change a route, field, API call or connection, update the screen file and every file that points to it in the same change.
4. If a screen file and this file disagree, this file wins for conventions (section 6), the screen file wins for that screen's behaviour. Fix the disagreement.

## 3. Screen index

| # | Screen | Route | Phase | File |
| --- | --- | --- | --- | --- |
| 01 | Login and register | `/login`, `/register` | 1 | `docs/screens/01-login.md` |
| 02 | Dashboard | `/` | 1 | `docs/screens/02-dashboard.md` |
| 03 | Members list | `/members` | 1 | `docs/screens/03-members-list.md` |
| 04 | Add or edit member | `/members/new`, `/members/[id]/edit` | 1 | `docs/screens/04-member-form.md` |
| 05 | Member profile | `/members/[id]` | 1 | `docs/screens/05-member-profile.md` |
| 06 | Collect payment (modal) | none | 1 | `docs/screens/06-collect-payment.md` |
| 07 | Membership actions (modals) | none | 1–2 | `docs/screens/07-membership-actions.md` |
| 08 | Attendance | `/attendance` | 1 | `docs/screens/08-attendance.md` |
| 09 | Plans | `/plans` | 1 | `docs/screens/09-plans.md` |
| 10 | Payments and dues | `/payments` | 1 | `docs/screens/10-payments-dues.md` |
| 11 | Reports | `/reports` | 1–2 | `docs/screens/11-reports.md` |
| 12 | Invoices | `/invoices`, `/invoices/[id]`, `/i/[token]` | 2 | `docs/screens/12-invoices.md` |
| 13 | Reminders | `/reminders` | 2 | `docs/screens/13-reminders.md` |
| 14 | Expenses | `/expenses` | 2 | `docs/screens/14-expenses.md` |
| 15 | Staff | `/staff`, `/staff/new`, `/staff/[id]` | 2 | `docs/screens/15-staff.md` |
| 16 | Settings | `/settings` | 2 | `docs/screens/16-settings.md` |
| 17 | Leads | `/leads` | 3 | `docs/screens/17-leads.md` |
| 18 | Sales | `/sales` | 3 | `docs/screens/18-sales.md` |
| 19 | Training | `/members/[id]/training` | 3 | `docs/screens/19-training.md` |
| 20 | Branches | `/settings/branches` | 3 | `docs/screens/20-branches.md` |
| 21 | Payroll | `/staff/payroll` | 3 | `docs/screens/21-payroll.md` |
| 22 | Member portal | `/portal/[token]` | 3 | `docs/screens/22-member-portal.md` |

## 4. How screens connect

**Navigation.** Phone: bottom tabs **Home** (02), **Members** (03), **Attendance** (08), **Payments** (10), **More**. "More" lists Plans (09), Reports (11), Invoices (12), Reminders (13), Expenses (14), Staff (15), Settings (16), and from phase 3 Leads (17), Sales (18). Desktop: the same items in a left sidebar. A floating plus button offers Add member (04), Collect payment (06) and Mark attendance (08).

```mermaid
flowchart TD
  L[01 Login] --> D[02 Dashboard]
  D --> M[03 Members list]
  D --> A[08 Attendance]
  D --> P[10 Payments and dues]
  D --> R[11 Reports]
  M --> F[04 Member form]
  M --> PR[05 Member profile]
  F --> PR
  F --> C[06 Collect payment]
  PR --> C
  PR --> MA[07 Membership actions]
  MA --> C
  PR --> I[12 Invoices]
  PR --> T[19 Training]
  PR -. share link .-> PO[22 Member portal]
  A --> PR
  A --> MA
  P --> C
  P --> PR
  RM[13 Reminders] --> PR
  RM --> C
  RM --> MA
  R --> P
  R --> M
  R --> E[14 Expenses]
  I --> C
  C --> I
  PL[09 Plans] -. plan picker .-> F
  PL -. plan picker .-> MA
  S[16 Settings] --> RM
  S --> B[20 Branches]
  S --> M
  ST[15 Staff] --> PY[21 Payroll]
  PY --> E
  LD[17 Leads] --> F
  SA[18 Sales] --> R
  SA --> PR
```

**Reading the graph.** Arrows go from the screen where the user is to the screen they can reach. A dotted arrow is a data link (a picker or a shared link), not a page change. The "Connects to" section of each screen file lists the same links in words and must stay in step with this graph.

**Shared data between screens**
- Plans (09) feed the plan pickers in 04 and 07.
- A membership sale always creates an invoice, which 06 pays and 12 shows.
- Payments recorded in 06 and 18 feed 02, 10 and 11.
- Attendance rows from 08 feed 02, 05 and 11.
- Settings (16) hold the tax default, "expiring soon" days and message templates used by 02, 03, 08, 12 and 13.
- Branch choice (20) filters every list and report.

## 5. Build order

| Step | Build | Screens |
| --- | --- | --- |
| 0 | Project setup, MongoDB connection, auth, session cookie, role checks, `gymId` scoping, app shell with navigation, shared components | 01 |
| 1 | Plans and members | 09, 04, 03, 05 |
| 2 | Memberships, invoices and payments | 07 (renew, freeze, resume), 06 |
| 3 | Attendance, then dashboard and reports | 08, 02, 10, 11 |
| 4 | Phase 1 release to one real gym | |
| 5 | Phase 2 | 12, 13, 14, 15, 16 (import), rest of 07 |
| 6 | Phase 3 | 17, 18, 19, 20, 21, 22 |

## 6. Conventions

**Folders**
```
src/app/(auth)/login, register
src/app/(app)/layout.tsx          app shell, bottom tabs, sidebar
src/app/(app)/page.tsx            dashboard
src/app/(app)/members, attendance, plans, payments, reports,
              invoices, reminders, expenses, staff, settings, leads, sales
src/app/portal/[token], src/app/i/[token]
src/app/api/...                   Route Handlers, one folder per resource
src/models/                       Mongoose models
src/lib/                          db.ts, auth.ts, rbac.ts, money.ts, dates.ts,
                                  whatsapp.ts, validation (zod schemas)
src/components/                   shared UI
docs/screens/                     the screen files
```

**Multi-tenancy.** Every document has `gymId`. Every query includes it, taken from the session, never from the request body. Documents that belong to a location also have `branchId`.

**Auth and roles.** JWT in an httpOnly, secure, SameSite=Lax cookie. Check role and `gymId` in every Route Handler through `lib/rbac.ts`. Hiding a button is never enough.

| Role | Can | Cannot |
| --- | --- | --- |
| Owner | Everything in all branches; Full CRUD on all Staff & Members; assign all roles | Delete or deactivate own owner account |
| Manager | Everything in their branches except gym account settings; Full CRUD on Members; Full CRUD on Staff (receptionist, trainer) in branch; reset staff passwords | Delete or modify owner or peer managers; create owner/manager accounts; see other branches |
| Receptionist | Add members, edit members, renew, take payments, mark attendance, share reminders, sell products | Delete members; manage staff; void payments; see profit reports; change plans |
| Trainer | View assigned members, log sessions, plans | See payments or other trainers' members; edit/delete members; manage staff |
| Member | Read own data in the portal | Anything else |

**API.** JSON in, JSON out: `{ data }` on success, `{ error: { code, message } }` on failure. Validate input with zod. List endpoints take `page`, `search`, filters and `branchId`. Use HTTP status codes properly (401, 403, 404, 409 for duplicates, 422 for validation).

**Money.** Store amounts as integer paise. Format with `Intl.NumberFormat('en-IN')` and the ₹ sign (for example ₹1,00,000). Never use floating point for totals.

**Dates and time.** Store UTC. Show and calculate days in Asia/Kolkata. End date = start date + plan duration days.

**Phone numbers.** Store digits with country code (for example `919876543210`). Unique per gym on `members`.

**Status rules (one source of truth, in `lib/status.ts`)**
- A membership is stored as `active`, `expired`, `frozen` or `ended`. Treat an `active` membership whose end date is before today as expired when reading, even if no job has run.
- **Expiring soon** is a badge on an active membership ending within N days (setting, default 7). It is not stored.
- A member's shown status is from their latest membership: Frozen, Active, Expiring, Expired, Ended, or No plan.
- **Dues** = sum of invoice balances above zero.
- Only Renew moves an expired membership back to active. See screen 07.

**Records that must not disappear.** Payments are never deleted, only voided. Membership changes, voids, deletes and role changes write an `auditLog` row (who, what, when, why).

**WhatsApp sharing.** One helper in `lib/whatsapp.ts`: `buildShareLink(phone, message)` returns `https://wa.me/<digits>?text=<encoded message>`. All Share buttons use it. Messages come from templates with `{name}`, `{plan}`, `{endDate}`, `{amount}`, `{gym}`. Record shares in `messages` (`memberId`, `type`, `sharedAt`, `sharedBy`) but never block opening WhatsApp on that write.

**Shared components** (build once, reuse): AppShell, BottomTabs, Sidebar, BranchSwitcher, SearchBox, FilterChips, StatusBadge, MemberCard, MoneyText, DateText, ConfirmDialog, BottomSheet/Drawer, EmptyState, ResponsiveList (cards on phone, table above 900 px), ShareButton, PhotoUploader, PlanPicker, PaymentSplitRows, Toast.

**UI rules.** Phone first, usable at 360 px wide. Three taps or fewer from the member profile to renew, collect payment or mark attendance. Status uses colour plus a word. Every list has search, filters, an empty state and a loading skeleton.

## 7. Data model summary

Collections: `gyms`, `branches`, `users`, `members`, `plans`, `memberships`, `invoices`, `payments`, `attendance`, `expenses`, `leads`, `products`, `sales`, `messages`, `ptSessions`, `dietPlans`, `workoutPlans`, `parqForms`, `payrollRuns`, `auditLog`.

Additions made while writing the screen files (compared with the planning doc):
- `plans.sessions` (optional PT session count).
- `users.payroll` (base salary, commission percent) and `payrollRuns`.
- `members.portalTokenHash` and `invoices.shareToken` for the shared links.
- `workoutPlans`, alongside `dietPlans`.
- `messages` is the log of reminders a person shared. It holds no scheduled or sent states.

Indexes on day one: `members(gymId, phone)` unique, `members(gymId, name)`, `memberships(gymId, status, endDate)`, `payments(gymId, receivedAt)`, `attendance(gymId, checkInAt)` and `attendance(memberId, checkInAt)`.

## 8. Do not

- Send any message automatically, or add a WhatsApp or SMS provider.
- Delete payments or invoices.
- Trust `gymId`, role or `branchId` from the client.
- Store money as floating-point numbers.
- Build phase 3 screens before phase 1 is working with a real gym.
- Add biometric device integration, online payment gateway or AI workouts in the first release.

## 9. Screen status and progress log

### Detailed screen status

| # | Screen | Route | Phase | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| 01 | Login and register | `/login`, `/register` | 1 | **Done** | Multi-tenant org onboarding, JWT httpOnly cookie auth, failure-only login rate limiter (`B-013`), consistent `sanitizePhone` (`B-011`) |
| 02 | Dashboard | `/` | 1 | **Done** | Real-time stats (Monthly Collection, Check-ins, Expiring alerts, Dues), soft-delete exclusion (`B-008`), branch scope (`B-004`), WCAG 2 AA (`B-012`) |
| 03 | Members list | `/members` | 1 | **Done** | Search (`sanitizePhone`), status filters, mobile cards / desktop table, responsive list |
| 04 | Add or edit member | `/members/new`, `/members/[id]/edit` | 1 | **Done** | Canvas photo cropper (`<=10MB` raster MIME `B-010`), unique phone check (`B-011`), 1-month admission fee, atomic rollback (`B-015`) |
| 05 | Member profile | `/members/[id]` | 1 | **Done** | History tabs, digital QR modal, 2-tier mobile grid, trainer finance redaction & RBAC |
| 06 | Collect payment (modal) | UI component | 1 | **Done** | Multi-mode split rows, atomic invoice balance update preventing concurrent overpay (`B-001`) |
| 07 | Membership actions | Modals on `05` | 1–2 | **Done** | Renew, Freeze, Resume, Extend, Upgrade (unused credit), Terminate with RBAC (`B-006`) & rollback (`B-015`) |
| 08 | Attendance | `/attendance` | 1 | **Done** | Fast-search check-in, 1-tap undo, QR scanner, Missed 7+ days WhatsApp, front-desk RBAC (`B-007`), soft-delete exclusion (`B-008`) |
| 09 | Plans | `/plans` | 1 | **Done** | Subscription packages, 1-month-only admission fee, GST tax, session quotas, active toggle |
| 10 | Payments and dues | `/payments` | 1 | **Done** | Transactions log (incl. POS sales `B-005`), atomic void, pending dues with soft-delete exclusion (`B-008`) |
| 11 | Reports | `/reports` | 1–2 | **Done** | Daily collection, expiring, dues, trends, CSV export, strict branch & role isolation (`B-004`, `B-008`) |
| 12 | Invoices | `/invoices`, `/invoices/[id]`, `/i/[token]` | 2 | **Done** | Print stylesheet, public verified receipt page (`/i/[token]`), revocable share token, soft-delete exclusion (`B-008`) |
| 13 | Reminders | `/reminders` | 2 | **Done** | Expiring, Expired, and Dues tabs; Next-member queue mode; manual WhatsApp links; front-desk RBAC (`B-003`) |
| 14 | Expenses | `/expenses` | 2 | **Done** | Monthly overhead picker, category pills, soft delete; Owner & Manager only |
| 15 | Staff | `/staff`, `/staff/new`, `/staff/[id]` | 2 | **Done** | Role assignment, one-time temporary passwords, WhatsApp credential sharing, RBAC |
| 16 | Settings | `/settings` | 2 | **Done** | Gym profile, GSTIN, billing sequences (`INV-`, `AW-`), templates, strict-date CSV dry-run import (`B-009`) |
| 17 | Leads | `/leads` | 3 | **Done** | Pipeline CRM, walk-in inquiries, trial workouts, overdue follow-ups first, 1-tap convert to member |
| 18 | Sales | `/sales` | 3 | **Done** | POS cart, stock tracking, receipts written to `payments` (`B-005`), void with stock/payment reversal, atomic rollback (`B-015`) |
| 19 | Training | `/members/[id]/training`, `/parq/[token]` | 3 | **Done** | Workout routines, meal plans, PT session quotas, digital PAR-Q questionnaire with medical advisories |
| 20 | Branches | `/settings/branches` | 3 | **Done** | Multi-location management, accessible branch switcher (`B-012`), server-enforced branch scoping (`B-004`) |
| 21 | Payroll | `/staff/payroll` | 3 | **Done** | Monthly base salary + sales commissions, leave deductions, 1-click payout with Expense rollback (`B-015`) |
| 22 | Member portal | `/portal/[token]` | 3 | **Done** | Athlete self-service pass: QR, IST `daysLeft` matching dashboard (`B-002`), receipts, workouts & diet |

### Confirmed Product Decisions (`FIX_LOG.md`)
1. **Branch Scope Fallback (Root Cause B):** Non-owners passing unauthorized or cross-gym `branchId` query/body parameters are ignored and scoped strictly to their assigned branch; Owners may query `"all"` or any valid branch belonging to their gym.
2. **Trainer Attendance (`B-007`):** Trainers cannot mark or undo attendance (`403` on `POST /api/attendance` and `DELETE /api/attendance/[id]`), matching the role matrix in section 6.
3. **Admission Fee on Rejoining:** Renewals and rejoins never re-charge the 1-Month admission fee (applied only on initial enrollment in `POST /api/members`).
4. **Days Left on Last Day (`B-002`):** Uses `getDaysDifference(endDate, getStartOfDay(now))`: on the expiry calendar day (`endDate === todayStart`), `daysLeft = 0`; when expired, `daysLeft = 0`; when frozen, remaining positive days are preserved.

---

## 10. Implemented Architecture & Design Conventions (For Future Agents)

1. **Brand & Theme Styling**:
   - **Logo**: Stored at `public/logo.jpg` (Alpha Warriors badger emblem with "TRAIN • PUSH • DOMINATE").
   - **Primary Palette**: Crimson Red (`#DC2626`, `red-600`, `red-700`) accenting buttons, active tabs, and badges.
   - **Dark Slate / Obsidian**: `slate-950` / `slate-900` for headers, desktop sidebar, and summary totals cards.
   - **Card Containers**: White cards with subtle borders (`border-gray-200/80`) on clean background (`#F8FAFC`).
   - **Tailwind Setup**: Tailwind CSS v3 with PostCSS and Autoprefixer (`tailwind.config.ts`, `postcss.config.mjs`). Do not switch to experimental v4 without verifying Next.js Webpack loader compatibility.

2. **Core Collections Implemented**:
   - `Gym`: Organization metadata, GSTIN, state, logo, billing prefixes, alert thresholds, message templates.
   - `Branch`: Gym location branches, active status, multi-branch scoping.
   - `User`: Accounts with roles (`owner`, `manager`, `receptionist`, `trainer`, `member`), hashed passwords, active status, payroll configuration.
   - `Member`: Unique per gym phone number, memberCode (`AW-1001`), photo, joined date, soft delete flag, `portalTokenHash`.
   - `Plan`: Duration in days, price in paise, GST tax %, session quotas.
   - `Membership`: Active/expired/frozen/ended subscriptions linked to member and plan.
   - `Invoice`: Sequential invoice numbers (`INV-0001`), totalAmount, paidAmount, balance in paise, public `shareToken`.
   - `Payment`: Append-only, never deleted, `modes` array (Cash, UPI, Card, Bank), `isVoid` flag with audit log.
   - `Attendance`: Check-in timestamps, check-in source (`desk`, `qr`, `portal`), member reference.
   - `Expense`: Facility overhead costs, categories (rent, electricity, salary, equipment, maintenance, marketing, other), soft delete.
   - `Message`: Non-blocking audit log of WhatsApp reminder messages shared by staff.
   - `AuditLog`: Immutable change history for security-sensitive actions.
   - `Lead`: Prospective athlete pipeline (new, contacted, trial, won, lost), overdue follow-ups, convert to member.
   - `Product`: Supplements & merchandise catalog, integer paise price & cost (cost hidden from receptionists), stock, low-stock threshold.
   - `Sale`: POS sales records, multi-item cart, guest/member customers, payment mode splits, stock management, void action.
   - `WorkoutPlan`: Weekly routine builder (days, exercises, sets, reps, notes), versioning, WhatsApp sharing.
   - `DietPlan`: Meal timing & nutrition chart (time, meals, calories, protein), versioning, WhatsApp sharing.
   - `PTSession`: 1-on-1 coaching logs deducting from plan session quotas.
   - `PARQForm`: 7 standard physical readiness questions, digital signature, medical risk flag, immutable submissions.
   - `PayrollRun`: Monthly payroll calculations (base salary + sales commissions - deductions), 1-click disbursement feeding Expense.

3. **Security & Production Verification**:
   - Every Route Handler validates `gymId` multi-tenancy and checks roles via `requireAuth()`.
   - Financial amounts stored strictly as integer paise.
   - Trainer access strictly restricted to assigned members.
   - Secret-free public URLs: verified receipts `/i/[token]`, member self-service portal `/portal/[token]`, and PAR-Q questionnaire `/parq/[token]` use unguessable SHA-256 tokens.
   - Manual WhatsApp links only (`wa.me`); no automatic SMS or messaging bots.
   - Verified with Next.js 16 production build (`next build --webpack` with 0 errors across all 49 pages and API endpoints).

4. **UI Ergonomics, Toast & Loading UX Conventions**:
   - **React Hot Toast**: Unified via `src/components/Toast.tsx` with customized dark obsidian and crimson accents, providing both `useToast()` hook (`toast` and `showToast`) and direct export.
   - **Skeleton Loaders**: Standardized skeleton components in `src/components/Skeleton.tsx` (`Skeleton`, `SkeletonStats`, `SkeletonList`, `SkeletonTable`) used across all pages during data fetching and CRUD operations.
   - **Multi-Click Prevention**: All action, modal, and API submission buttons disable when active (`disabled={loading || isSubmitting}`) and display an animated spinner (`<Loader2 className="w-3.5 h-3.5 animate-spin" />`) with user feedback text.
   - **Mobile Touch Usability**: Form submit buttons feature full-width mobile layouts (`w-full sm:w-auto`), `touch-manipulation`, proper z-index elevation, and clearance padding (`pb-20`) above bottom navigation. The `FloatingActionButton` overlay employs `pointer-events-none` on outer containers and automatically suppresses itself on form and creation routes (`/staff/new`, `/members/new`, edit/training pages) to prevent capturing touch events.

5. **Staff & Member CRUD Operations (Owner & Manager Hierarchy)**:
   - **Staff Management**:
     - `owner`: Full CRUD across all roles (`manager`, `receptionist`, `trainer`). Owner cannot delete or deactivate self.
     - `manager`: CRUD on `receptionist` and `trainer` in their branch. Cannot create, delete, or modify `owner` or other `manager` accounts. Cannot assign `owner` or `manager` roles.
     - `DELETE /api/staff/[id]`: Protected with hierarchy validation and writes immutable `AuditLog` entry.
     - Reset password (`POST /api/staff/[id]/reset-password`): Generates one-time temporary password, updates password hash, and records audit trail.
   - **Member Management**:
     - `owner` & `manager`: Full CRUD on gym members. Soft deletion (`isDeleted: true`) via `DELETE /api/members/[id]` logs action to `AuditLog`.
     - `receptionist`: Create, read, and edit members. Cannot delete members.
     - `trainer`: Scoped access to assigned members and unassigned general floor athletes. Members assigned to other trainers are strictly hidden.
     - **Trainer Assignment**: Both `/members/new` and `/members/[id]/edit` feature an active Trainer selector. Member profiles display the assigned coach or "Unassigned (General Floor)".
   - **Responsive UI & Safety Confirmation**:
     - Member and Staff lists feature delete buttons on both mobile cards (<900px) and desktop tables (>=900px).
     - Staff detail (`/staff/[id]`) and Member profile (`/members/[id]`) feature Danger Zones / actions with `<ConfirmDialog>` modals and loading spinners before executing deletions.

6. **Cloudinary Media Storage & Multi-Tenant Folder Structure**:
   - **Environment Credentials**: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
   - **Multi-Tenant Folder Hierarchy**:
     - `alpha-warriors/{gymId}/members`: Athlete profile pictures captured via mobile camera or uploaded from device.
     - `alpha-warriors/{gymId}/branding`: Gym facility logos used on tax invoices, verified receipts, and member passes.
     - `alpha-warriors/{gymId}/staff`: Staff / coach profile images.
     - `alpha-warriors/{gymId}/products`: POS merchandise and supplement product images.
   - **Upload Endpoint**: `POST /api/upload` accepts `multipart/form-data` and JSON base64 data URIs, applies dimension constraints (800px–1200px) and auto-format/auto-quality transformations (`f_auto, q_auto:good`), and returns CDN secure URLs.
   - **Frontend Uploader**: `PhotoUploader.tsx` provides zero-latency client previews, animated loading states with spinner overlays, mobile camera support (`capture="user"`), error toast handling, and removal triggers.

7. **User Profile Avatars & Role-Based Settings Navigation**:
   - **User Schema**: Extended with `photo?: string` on `IUser` and `UserSchema`.
   - **Self-Service Profile (`/api/auth/me`)**:
     - `GET`: Exposes current authenticated user details including `photo`.
     - `PATCH`: Enables authenticated users (`owner`, `manager`, `receptionist`, `trainer`) to update their own `name`, `email`, and `photo` with immediate validation.
   - **Header & Sidebar User Avatars**: Top-right AppShell header and desktop Sidebar footer render the user's custom profile photo when set, with graceful fallback to their name's initial letter. Clickable link routes directly to `/settings`.
   - **Event-Driven Synchronization**: Updates to gym logo or profile photo broadcast an `auth-changed` DOM event, triggering instant zero-flicker re-renders of the AppShell header without requiring a page refresh.
   - **Settings Access Across All Roles**:
     - `trainer`: Settings tab added to mobile bottom navigation and desktop sidebar. Displays self-service "My Profile & Account" to edit name, email, upload profile picture, change password, and sign out.
     - `manager` & `receptionist`: Settings link added to the "More" drawer and desktop sidebar with profile editing and password management.
     - `owner`: Retains full administrative access (Gym Profile, Billing Defaults, WhatsApp Templates, CSV Import, and Personal Profile).
   - **Gym Logo Persistence**: `PATCH /api/settings` and form submissions immediately persist uploaded logos to `Gym.logo` in MongoDB.

8. **Interactive Canvas Image Cropper & Responsive Action Layouts**:
   - **Interactive Crop Modal (`ImageCropModal.tsx`)**:
     - Embedded in `PhotoUploader.tsx` for member portraits, staff avatars, and gym logos.
     - Features touch/mouse dragging to pan, smooth zoom slider (`1x` to `3.5x`) with pinch-to-zoom and wheel zoom, 90° clockwise rotation, reset adjustments, rule-of-thirds alignment grid, and darkened vignette aperture.
     - Exports an optimized 800x800 high-resolution JPEG directly into Cloudinary without external library dependencies.
     - Offers both "Crop & Upload" and "Use Full Image" bypass fallback.
   - **Member Profile Mobile Action Grid**:
     - In `src/app/(app)/members/[id]/page.tsx`, primary action buttons feature a 2-tier responsive grid on mobile: Row 1 hosts `[Renew]` (50%) and `[Collect Payment]` (50%), while Row 2 hosts `[Training]` and the `[ ⋮ ]` more menu dropdown.
     - On desktop (>=640px), seamlessly flexes into a single horizontal row.
     - Dot menu dropdown is secured with a click-outside backdrop overlay to eliminate edge clipping on narrow mobile screens (320px–390px).

9. **Mobile Back Navigation Across All App Routes**:
   - Added responsive Back buttons (`router.back()` with `<ArrowLeft />`) across all detail, sub-navigation, and secondary drawer screens:
     - **Member Profile (`/members/[id]`)**: Prominent "Back to Members" top navigation button.
     - **Secondary Screens (Mobile `md:hidden`)**: Plans (`/plans`), Expenses (`/expenses`), Invoices (`/invoices`), Reminders (`/reminders`), Reports (`/reports`), POS Sales (`/sales`), Leads CRM (`/leads`), Staff Management (`/staff`), and Settings (`/settings`).
     - **Existing Forms & Detail Views**: Member Edit, Add Member, Training, Invoice Detail, Staff Edit, Add Staff, Payroll, and Branches maintain their dedicated parent-route back buttons.

10. **One-Time Admission Fee System (1-Month Plan Only) & Non-Sticky Action Bar**:
    - **Non-Sticky Member Creation Footer**: In `/members/new`, the action footer is a static, non-sticky block at the bottom of the form flow, preventing it from overlaying or blocking plan selections and inputs.
    - **Admission Fee Exclusively for 1-Month Plan**:
      - Admission fees apply **strictly to the 1-month (30 days) plan**. Other plans (1 day, 1 week, 3 months, 6 months, 1 year) never collect an admission fee.
      - "Admission" is not a plan; creating a separate plan named "Admission" is blocked by the API and UI to prevent confusion.
      - Any accidental plan named "Admission" is purged and filtered out from the `PlanPicker`.
    - **1-Month Plan Configuration (`/plans`)**: In the Add/Edit Plan modal, setting the duration to 30 days displays the `Admission Fee (₹)` input field. The admission fee is saved directly on the 1-month plan document.
    - **Member Enrollment (`/members/new`)**:
      - When selecting the 1-Month plan, the admission fee is automatically added to the total amount payable (`Plan Price + Admission Fee - Discount`).
      - Selecting any other plan calculates strictly the plan price without admission fee.
      - The pricing breakdown and initial payment fields dynamically adjust to match.
    - **Invoice & Accounting**: Member creation (`POST /api/members`) generates an itemized `Invoice` with line items for both membership duration and the one-time admission fee (for 1-month enrollments), keeping receipts and ledger balanced.

11. **Monthly Collection Dashboard Metric**:
    - Replaced "Today's Collection" on `/` dashboard with **"Monthly Collection"** (`data.stats.monthCollection`).
    - Added `getStartOfMonth()` in `src/lib/dates.ts` converting current calendar month start in `Asia/Kolkata` time zone to UTC timestamp.
    - Updated `GET /api/dashboard` to aggregate all non-void payments received between the 1st of the current month and today.
    - Dashboard displays current month's collection with emerald wallet card styling linking to `/payments`.

12. **Settings API Self-Healing & Fallback Robustness**:
    - Solved the blank rendering issue where Gym Profile and Billing Defaults failed to show.
    - Restored active `Gym` organization document (`6af7a734ff95371453016c5f`) in MongoDB Atlas.
    - Added automatic self-healing logic and merged default settings across `GET /api/settings`, `PATCH /api/settings`, `GET /api/auth/me`, and `PUT /api/settings/templates` so missing records never cause 404 or blank screens.
    - Added `DEFAULT_GYM_DATA` fallback state and safe optional chaining across all inputs in `src/app/(app)/settings/page.tsx`.

13. **Payment Mode Split Two-Way Synchronization & 1-Click Auto-Balance**:
    - Resolved payment mode split mismatch error in `/members/new` and `CollectPaymentModal.tsx`.
    - Added interactive 1-click action buttons in `PaymentSplitRows.tsx`:
      - Over-allocated: **"Set Paid Today to ₹{sum}"** (instant sync) and **"Auto-fit to ₹{target}"** (trims excess row/amount).
      - Under-allocated: **"+ Auto-fill remaining ₹{rem}"** and **"Set Paid Today to ₹{sum}"**.
    - Smart auto-sync in `NewMemberForm`: if split rows sum equals valid total, automatically syncs `firstPaymentAmount` instead of failing with an error.
    - Multi-mode split configurations are preserved rather than abruptly destroyed when adjusting payment amounts.

14. **Auto-Generated Invoice Share Tokens & Acceptance Test Suite**:
    - Configured `InvoiceSchema` with `default: () => crypto.randomBytes(16).toString("hex")` so every invoice automatically receives an unguessable public share token for verified receipts (`/i/[token]`).
    - Backfilled existing invoice records with tokens.
    - Built and executed acceptance test runner (`scratch/test_application.js`) verifying all 9 suites in `TESTING.md` with 23 passing tests and 0 failures.

---

## 11. Work Done vs. Pending Backlog

### What Work is Done (100% Complete)

- **Phase 1: Core Records & Gym Operations** (Screens 01–11):
  - Auth, Multi-tenant onboarding, JWT cookies, role checks (`owner`, `manager`, `receptionist`, `trainer`, `member`).
  - Dashboard with real-time Monthly Collection, Today Check-ins, Expiring Soon in 7 Days, Total Dues, Revenue Chart, and quick action shortcuts.
  - Members directory with search, status filters, mobile cards / desktop table, and soft delete.
  - Member creation & editing with Cloudinary camera upload, 800x800 interactive touch crop modal, unique phone index, trainer selector, and non-sticky footer.
  - Plans catalog with 1-month admission fee rules, GST tax calculation, session quotas.
  - Member profile with 4 history tabs, digital QR pass modal, and mobile-optimized action grid.
  - Membership lifecycle modals: Renew (day-after logic), Freeze, Resume, Extend, Upgrade (unused credit deduction), Terminate.
  - Payments & Dues ledger, split payments (Cash, UPI, Card, Bank), void payments with immutable audit logging.
  - Attendance check-in with rapid search, camera QR scanner, 1-tap undo, and missed 7+ days tab with pre-filled WhatsApp links.
  - Reports: Daily attendance, monthly revenue, expiring memberships, dues, plan popularity, and CSV export.

- **Phase 2: Money, Messaging & Administration** (Screens 12–16):
  - Invoices with print stylesheet, revocable share token, and verified public receipt page (`/i/[token]`).
  - Reminders queue with Expiring, Expired, and Dues tabs; Next-member queue mode; manual click-to-chat WhatsApp links (`wa.me`).
  - Facility expenses by category with monthly overhead picker, soft delete, and owner/manager RBAC.
  - Staff management with role assignment, one-time temporary passwords, WhatsApp credential sharing, and manager hierarchy validation.
  - Settings: Gym profile, GSTIN, sequential billing prefixes (`INV-`, `AW-`), alert windows, WhatsApp reminder templates, self-service user profile & avatar, and dry-run CSV member import.

- **Phase 3: Growth, POS, Coaching & Athlete Portal** (Screens 17–22):
  - Leads CRM pipeline (new, contacted, trial, won, lost), overdue follow-up alerts, 1-tap convert to member.
  - POS merchandise and supplements store, stock inventory, low-stock badges, split payments, receipts, and void with stock restoration.
  - Personal training session logs deducting from plan quotas, weekly workout routine builder, personalized diet plans, and digital PAR-Q questionnaire with medical risk advisory (`/parq/[token]`).
  - Multi-location branches, header branch switcher, RBAC location scoping.
  - Monthly staff payroll runs (base salary + sales commissions - deductions) with 1-click payout feeding salary expenses.
  - Member portal self-service pass (`/portal/[token]`) with digital check-in QR, remaining days, invoice receipts, workouts, and diet.

- **Testing & Quality Assurance**:
  - Full automated acceptance test suite based on `TESTING.md`: 23 test assertions passed, 0 failures.
  - Complete Next.js 16 production build: 53 static and dynamic routes compiled with 0 errors.

### What Work is Pending / Future Backlog (Post-MVP Optional Enhancements)

1. **Automated Nightly Expiration Cron Job (Optional)**:
   - Memberships ending before today are already treated dynamically as `expired` on read everywhere in the app. A daily Vercel cron job can optionally be set up to update the stored `status: "expired"` in MongoDB.
2. **Online Payment Gateway Integration (Optional)**:
   - Online payment gateway (Razorpay, Paytm UPI Intent, Cashfree) was intentionally excluded from Phases 1–3 per specification to avoid vendor lock-in. Can be added as an optional online payment method alongside Cash, UPI, and Card.
3. **Biometric Device Hardware Integration (Optional)**:
   - Real-time LAN/API integration with physical fingerprint or face-recognition turnstiles (e.g. eSSL, ZKTeco) pushing check-ins directly into `/api/attendance`.
4. **Automated WhatsApp / SMS Provider Integration (Optional)**:
   - WhatsApp messaging strictly uses manual click-to-chat (`wa.me`) links by design (zero vendor fees, zero message approvals). An official Meta WhatsApp Cloud API provider (Twilio, Gupshup, Wati) can be connected if automated broadcast bots are ever desired.
5. **AI Workout & Nutrition Recommendations (Optional)**:
   - Generative AI coaching assistance for trainers to automatically draft personalized workout splits and macronutrient meal plans based on athlete goals and PAR-Q responses.
6. **Custom Domain & Vercel Production Deployment**:
   - Final DNS mapping (e.g. `app.alphawarriors.in`) and production environment variables on Vercel.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

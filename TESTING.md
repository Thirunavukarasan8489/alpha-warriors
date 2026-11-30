# Gym Management Web App – MVP, Schema & Screen Plan

Nov 12, 2026 · @Thirunavukarasan

## Overview

This is a responsive web app where a gym owner and front desk manage members, plans, payments, attendance and reports from any phone, tablet or desktop, with nothing to install. It follows the feature set of DGymBook's owner app, rebuilt for the browser.

- **Users:** owner, branch manager, receptionist, trainer, and a read-only member portal.
- **Phone first:** every screen works at phone width and expands to a table view on desktop.
- **Three-tap rule:** renew, settle dues and mark attendance are each reachable within three taps of the member profile.
- **WhatsApp, sent by hand:** the app lists who needs a reminder or invoice, and a Share button opens WhatsApp with the message ready. Staff press send, and nothing goes out automatically.
- **Installable:** ship it as a PWA so owners can add it to their home screen.
- **Assumed context:** India, with rupee amounts and GST on invoices.

## MVP scope

Build in three phases: core records first, then money and messaging, then growth features. Phase 1 alone replaces a paper register for a single-branch gym.

| Phase | Features | Why this order |
| --- | --- | --- |
| 1. Core records | Login and gym setup; members (add, edit, search, filter, photo); plans; memberships (create, renew, expire); payments and dues; attendance (manual and QR); dashboard; reports for daily collection, expiring plans and dues | Covers what an owner checks every day |
| 2. Money and messaging | Invoice PDF shared on WhatsApp; split payments; expenses; freeze, extend, upgrade and end membership; a reminders list with a WhatsApp Share button; staff roles; Excel member import | Reminders and invoices are what owners praise most in DGymBook reviews |
| 3. Growth | Leads and enquiries; product sales and stock; personal training sessions; diet and workout plans; PAR-Q form; multi-branch; trainer login; member portal; staff payroll | Needs phases 1 and 2 data to be useful |

Leave out of the first release: biometric device integration, AI workout generation and online payment gateway. Each needs hardware, a vendor or a compliance step, and none blocks daily use.

## Roles and permissions

Five roles cover a typical gym. Money and settings stay with the owner; the front desk handles daily work; trainers see only their own members.

| Role | Can do | Cannot do |
| --- | --- | --- |
| Owner | Everything, across all branches, including reports, staff, plans and settings | Nothing is blocked |
| Branch manager | Everything inside their branch except billing of the app itself | See other branches |
| Receptionist | Add members, renew, take payments, mark attendance, send reminders | Delete payments, see profit reports, change plans |
| Trainer | View assigned members, log sessions, assign diet and workout plans | See payments or other trainers' members |
| Member (portal) | View own plan, dues, attendance and invoices | Edit anything |

Store the role on the staff record and check it on the server for every request. Hiding a button on screen is not enough.

## Database schema

Use MongoDB with one `gymId` on every document, so one deployment serves many gyms and a query can never cross gyms. Member status and dues are derived from memberships and payments rather than stored twice.

| Collection | Key fields | Notes |
| --- | --- | --- |
| gyms | name, ownerId, phone, address, gstin, currency, settings | One per customer |
| branches | gymId, name, address, phone | Phase 3 uses several; phase 1 uses one default |
| users | gymId, branchIds, name, phone, email, passwordHash, role, active | Staff and owners; role from the roles table above |
| members | gymId, branchId, memberCode, name, phone, whatsapp, dob, gender, photoUrl, address, joinDate, trainerId, notes | Search by name or phone |
| plans | gymId, name, durationDays, price, taxPercent, active | Prices are copied onto the membership when sold |
| memberships | gymId, memberId, planId, startDate, endDate, status, priceCharged, discount, frozenFrom, frozenTo, renewedFromId, renewalNote | status: active, expired, frozen, ended |
| invoices | gymId, number, memberId, membershipId, items, taxAmount, total, paidAmount, balance | Number is sequential per gym |
| payments | gymId, invoiceId, memberId, receivedAt, receivedBy, splits (mode, amount), note | Splits allow cash plus UPI in one payment |
| attendance | gymId, branchId, memberId, checkInAt, source, markedBy | source: manual, qr, biometric |
| expenses | gymId, branchId, category, amount, date, note |  |
| leads | gymId, name, phone, source, status, followUpDate, assignedTo, convertedMemberId | Phase 3 |
| products and sales | product: name, price, cost, stock; sale: items, memberId or guestName, total, splits | Phase 3 |
| messages | gymId, memberId, type, sharedAt, sharedBy | One row each time staff share a reminder, so the list can show who was already reminded |
| ptSessions, dietPlans, parqForms | memberId, trainerId, date, content | Phase 3 |
| auditLog | gymId, userId, action, target, at | Who deleted or edited a payment |

Indexes to create on day one:

- members: gymId + phone (unique), gymId + name
- memberships: gymId + status + endDate, which powers the expiring-soon list
- payments: gymId + receivedAt, which powers daily collection
- attendance: gymId + checkInAt, and memberId + checkInAt

Run a nightly job that sets memberships past their end date to expired. It does not send any messages, and you can skip it at first by comparing the end date with today when listing. Never delete payments; mark them void and write to auditLog.

## Screen plan

The app needs 15 screens in phases 1 and 2, plus 6 more in phase 3. Navigation is a bottom tab bar on phones (Home, Members, Attendance, Payments, More) and a left sidebar on desktop. A floating plus button offers the three daily actions: add member, collect payment, mark attendance.

| Screen | Route | What it shows | Main actions | Phase |
| --- | --- | --- | --- | --- |
| Login | /login | Phone or email and password | Sign in, reset password | 1 |
| Dashboard | / | Today's collection, new members, check-ins, expiring in 7 days, dues total, revenue chart | Tap a card to open its filtered list | 1 |
| Members list | /members | Search box, filter chips (active, expiring, expired, dues), photo, name, plan, end date | Open profile, call, WhatsApp, add member | 1 |
| Add or edit member | /members/new | Name, phone, photo, date of birth, plan, start date, first payment | Save, save and collect payment | 1 |
| Member profile | /members/:id | Header with photo, status and dues; tabs for memberships, payments, attendance, notes | Renew, collect payment, freeze, extend, upgrade, end, send invoice | 1 |
| Collect payment | modal on profile | Amount due, mode, split rows, receipt preview | Save, share receipt on WhatsApp | 1 |
| Attendance | /attendance | Today's check-in list, search to mark, QR scanner, missed-for-7-days list | Mark in, undo, call absent member | 1 |
| Plans | /plans | Plan cards with duration and price | Add, edit, deactivate | 1 |
| Payments and dues | /payments | Tabs for transactions and dues, date filter, totals | Collect, void, export | 1 |
| Reports | /reports | Daily collection, expiring, dues, new members, revenue by plan | Pick range, export | 1 |
| Invoices | /invoices | List with number, member, total, balance | Open PDF, share, print | 2 |
| Reminders | /reminders | Lists for expiring soon, expired and dues, each row with a ready message | Share on WhatsApp, edit the message template, mark as reminded | 2 |
| Expenses | /expenses | Dated list by category with monthly total | Add, edit | 2 |
| Staff | /staff | Staff list with role and branch | Invite, change role, deactivate | 2 |
| Settings | /settings | Gym details, GST, branches, message templates, Excel import | Edit, import members | 2 |
| Leads | /leads | Pipeline by status with follow-up dates | Add, follow up, convert to member | 3 |
| Sales | /sales | Product list, stock, sale entry | Sell to member or guest | 3 |
| Training | /members/:id/training | Diet plan, workout plan, PT sessions, PAR-Q | Assign, log session, send form link | 3 |
| Branches | /settings/branches | Branch list and branch switcher | Add branch, switch | 3 |
| Payroll | /staff/payroll | Salary, commission, deductions, leave per staff | Run month | 3 |
| Member portal | /portal | Own plan, dues, attendance, invoices | View, pay link | 3 |

Layout rules that keep it usable on any device:

- Lists become cards on phones and tables above 900 px wide.
- Forms open as a bottom sheet on phones and a side drawer on desktop.
- Every list has search, a filter chip row and an empty state with one action.
- Status uses colour plus a word, for example green Active, amber Expiring, red Expired, grey Frozen.

## Key flows

Four flows carry most of the daily traffic, so build and test these first.

**Add a new member**

1. Receptionist taps Add member and enters name, phone and photo.
2. They pick a plan. The start date defaults to today and the end date is calculated from the plan duration.
3. They take the first payment, which creates the invoice and the payment together.
4. The app offers to send the receipt on WhatsApp.

**Renew a membership**

1. Open the member profile and tap Renew. The current plan is pre-selected.
2. The new membership starts the day after the old one ends, or today if the old one has already expired.
3. Collect payment as above.

**Mark attendance**

1. Search by name or phone, or scan the member's QR code.
2. The app records the check-in and shows a warning if the membership is expired or dues are pending.
3. A second check-in on the same day asks for confirmation instead of adding a duplicate.

**Send a reminder**

1. Open Reminders and choose a list: memberships ending soon, memberships that ended recently, or invoices with a balance. The day offsets are settings, with defaults of 3 days before expiry, the expiry day and 3 days after.
2. Each row shows the member and a ready message built from the template, with the name, plan, date and amount filled in.
3. Tapping Share opens WhatsApp for that member with the message ready. The staff member presses send, and the app records it so the row shows as reminded.

A membership moves between four stored statuses, shown below.

&#91;embedded content: membership status flow · 4 statuses\]

A renewal is the only way from expired back to active. Freezing pauses an active membership and extends its end date by the days frozen.

## Build roadmap and stack

A solo MERN developer can plausibly reach a usable product after about 4 weeks and all three phases in about 14 weeks. This is a rough estimate, so adjust it after the first sprint.

&#91;embedded content: build roadmap · 3 phases, 2 gates\]

Each diamond is a good moment to demo to a real gym before starting the next phase.

**Suggested stack**

- **Front end:** Nextjs with App folder structure, a  Tailwind, and PWA support for installing on a home screen.
- **API:** Node and Express with JWT in httpOnly cookies, and middleware that checks the role and `gymId` on every request.
- **Database:** MongoDB Atlas with Mongoose, using the schema and indexes above.
- **Files:** member photos and invoice PDFs in object storage such as S3 or Cloudinary, with PDFs generated on the server.
- **QR check-in:** each member's code printed as a QR; scanning uses the phone browser's camera.
- **Scheduler:** optional. A once-a-day Vercel cron job can mark expired memberships, but nothing is sent automatically.
- **WhatsApp sharing:** use a click-to-chat link such as wa.me with the member's number and the message pre-filled, opened from the Share button. Store phone numbers with the country code, such as 91 for India, so the link works. No provider, fees or template approval are needed.

**Risks to plan for**

- **Duplicate or wrong payments:** make payments append-only and void instead of delete.
- **Slow lists at 5,000 members:** paginate and use the indexes listed above.
- **Data import:** owners keep members in Excel, so build an import preview that reports bad phone numbers before saving.

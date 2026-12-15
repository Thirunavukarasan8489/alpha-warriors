# Screen 04 – Add or edit member

- **Routes:** `/members/new`, `/members/[id]/edit`
- **Phase:** 1 (leads prefill added in phase 3)
- **Roles:** owner, manager, receptionist
- **Reads:** `plans`, `users` (trainers), `members` (edit) · **Writes:** `members`, `memberships`, `invoices`, `payments`

## Purpose
Create or correct a member record. When creating, it can also sell the first plan and take the first payment in one go.

## Layout
- Phone & Desktop: clean responsive flow with a non-sticky footer action bar (prevents overlaying plan selection).
- Sections: Details (with client-side 800×800 canvas cropper), Plan (create only), First payment (create only).

## Fields
| Field | Rules |
| --- | --- |
| Photo | Camera or upload, interactive 800×800 cropper before upload (`JPEG`/`PNG`/`WEBP`/`GIF` <= 10MB) |
| Name | Required |
| Phone | Required. Normalized to country-code digits (`sanitizePhone`, unique per gym) |
| WhatsApp | "Same as phone" checkbox on by default |
| Date of birth, gender, address, notes | Optional |
| Trainer | Optional, active staff with the trainer role |
| Plan | Required on create (`"Admission"` cannot be created as a plan). For 1-month (30-day) plans, the plan's one-time `admissionFee` is automatically added (`Plan Price + Admission Fee - Discount`). End date = start date + plan duration |
| Start date | Defaults to today (IST) |
| Discount | Optional amount, cannot exceed `plan.price + admissionFee` |
| First payment | Optional amount and split mode rows with two-way auto-sync helpers (`06-collect-payment.md`) |

`memberCode` is generated automatically (prefix and next number per gym).

## Actions
| Action | Result | API |
| --- | --- | --- |
| Save | Creates the member, and the membership, itemized invoice (membership + optional admission fee line), and payment when filled, with compensating rollback if any write fails. Then opens the profile | `POST /api/members` |
| Save and collect payment | Saves, then opens `06-collect-payment.md` for the new invoice | same |
| Save (edit) | Updates details only (including assigned trainer). Plan changes are done from the profile | `PATCH /api/members/:id` |

## Rules
- Duplicate phone: inline error naming the existing member, with a link to their profile.
- Edit never changes memberships or invoices.

## Connects to
- **From:** `03-members-list.md` (Add), `02-dashboard.md` (plus button), `05-member-profile.md` (Edit), `17-leads.md` (Convert, prefilled).
- **To:** `05-member-profile.md` after save, `06-collect-payment.md`.

## Done when
- [x] A new member with plan and payment is created atomically or rolled back cleanly on failure.
- [x] Duplicate phones are blocked on the server, not just the form.
- [x] Works with a phone camera for the photo.

import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as publicInvoiceGET } from "@/app/api/invoices/public/[token]/route";
import { POST as revokeInvTokenPOST } from "@/app/api/invoices/[id]/share-token/route";
import { GET as remindersGET } from "@/app/api/reminders/route";
import { POST as remindersLogPOST } from "@/app/api/reminders/log/route";
import { POST as messagesPOST } from "@/app/api/messages/route";
import { GET as expensesGET, POST as expensesPOST } from "@/app/api/expenses/route";
import { POST as leadConvertPOST } from "@/app/api/leads/[id]/convert/route";
import { GET as productsGET } from "@/app/api/products/route";
import { POST as salesPOST } from "@/app/api/sales/route";
import { POST as saleVoidPOST } from "@/app/api/sales/[id]/void/route";
import { GET as branchesGET } from "@/app/api/branches/route";
import { GET as payrollGET } from "@/app/api/payroll/route";
import { POST as payrollPayPOST } from "@/app/api/payroll/[id]/pay/route";
import { POST as importPOST } from "@/app/api/members/import/route";
import { GET as portalGET } from "@/app/api/portal/[token]/route";
import { GET as parqGET, POST as parqPOST } from "@/app/api/parq/[token]/route";
import { POST as uploadPOST } from "@/app/api/upload/route";
import { GET as paymentsGET } from "@/app/api/payments/route";
import { GET as dashboardGET } from "@/app/api/dashboard/route";
import { GET as reportGET } from "@/app/api/reports/[name]/route";
import { Invoice, Lead, Product, Member, Message, PARQForm, PayrollRun, User, Expense, Plan, Membership, Payment } from "@/models";
import { getStartOfDay, addDays, formatDate } from "@/lib/dates";
import crypto from "crypto";

describe("API Phase 2 & Phase 3 Endpoints - Invoices, Reminders, Expenses, POS, Payroll, Portal, PAR-Q, Import & Upload", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("Invoices public link (/api/invoices/public/[token]): returns single invoice, revoking breaks old link", async () => {
    const invoice = await Invoice.findOne({ gymId: ctx.gymA._id, shareToken: { $exists: true } });
    expect(invoice).toBeDefined();

    // Valid token without auth
    setTestUser("anonymous", ctx);
    const validRes = await publicInvoiceGET(new NextRequest(`http://localhost:3000/api/invoices/public/${invoice!.shareToken}`), {
      params: Promise.resolve({ token: invoice!.shareToken! }),
    });
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.data.invoiceNumber).toBe(invoice!.invoiceNumber);

    // Unknown token returns 404
    const missingRes = await publicInvoiceGET(new NextRequest("http://localhost:3000/api/invoices/public/randomnonexistenttoken999"), {
      params: Promise.resolve({ token: "randomnonexistenttoken999" }),
    });
    expect(missingRes.status).toBe(404);

    // Regenerate/revoke share token as owner
    setTestUser("owner", ctx);
    const oldToken = invoice!.shareToken!;
    const regenRes = await revokeInvTokenPOST(new NextRequest(`http://localhost:3000/api/invoices/${invoice!._id}/share-token`, { method: "POST" }), {
      params: Promise.resolve({ id: invoice!._id.toString() }),
    });
    expect(regenRes.status).toBe(200);

    // Old token must fail with 404
    setTestUser("anonymous", ctx);
    const revokedRes = await publicInvoiceGET(new NextRequest(`http://localhost:3000/api/invoices/public/${oldToken}`), {
      params: Promise.resolve({ token: oldToken }),
    });
    expect(revokedRes.status).toBe(404);
  });

  it("Reminders: Trainer cannot access financial dues reminders, and logging reminder only writes Message row", async () => {
    setTestUser("trainer1", ctx);
    const trainerDuesRes = await remindersGET(new NextRequest("http://localhost:3000/api/reminders?type=dues"));
    expect(trainerDuesRes.status).toBe(403);

    setTestUser("receptionist", ctx);
    const remRes = await remindersGET(new NextRequest("http://localhost:3000/api/reminders?type=expiring"));
    expect(remRes.status).toBe(200);
    const remJson = await remRes.json();
    expect(remJson.data.templates).toBeDefined();

    const m = await Member.findOne({ gymId: ctx.gymA._id, isDeleted: false });
    const logRes = await remindersLogPOST(
      new NextRequest("http://localhost:3000/api/reminders/log", {
        method: "POST",
        body: JSON.stringify({ memberId: m!._id.toString(), type: "reminder_expiring" }),
      })
    );
    expect(logRes.status).toBe(200);
    expect((await logRes.json()).success).toBe(true);

    const logExpiredRes = await remindersLogPOST(
      new NextRequest("http://localhost:3000/api/reminders/log", {
        method: "POST",
        body: JSON.stringify({ memberId: m!._id.toString(), type: "reminder_expired" }),
      })
    );
    expect(logExpiredRes.status).toBe(200);
    expect((await logExpiredRes.json()).success).toBe(true);

    const loggedMsg = await Message.findOne({ gymId: ctx.gymA._id, memberId: m!._id, type: "reminder_expiring" });
    expect(loggedMsg).toBeDefined();
    const loggedExpMsg = await Message.findOne({ gymId: ctx.gymA._id, memberId: m!._id, type: "reminder_expired" });
    expect(loggedExpMsg).toBeDefined();

    // Direct /api/messages endpoint (used by ShareButton) also accepts reminder_expired & reminder_expiring
    const msgRes = await messagesPOST(
      new NextRequest("http://localhost:3000/api/messages", {
        method: "POST",
        body: JSON.stringify({ memberId: m!._id.toString(), type: "reminder_expired" }),
      })
    );
    expect(msgRes.status).toBe(200);
    expect((await msgRes.json()).data.success).toBe(true);
  });

  it("Expenses: Owner/Manager CRUD works; Receptionist is forbidden (403)", async () => {
    setTestUser("receptionist", ctx);
    const recRes = await expensesGET(new NextRequest("http://localhost:3000/api/expenses"));
    expect(recRes.status).toBe(403);

    setTestUser("manager", ctx);
    const postRes = await expensesPOST(
      new NextRequest("http://localhost:3000/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category: "equipment",
          amountRupees: 2500,
          note: "Kettlebell replacement",
          date: new Date().toISOString(),
        }),
      })
    );
    expect(postRes.status).toBe(201);
  });

  it("Leads conversion marks lead status=won", async () => {
    setTestUser("receptionist", ctx);
    const lead = await Lead.findOne({ gymId: ctx.gymA._id, status: "new" });
    const res = await leadConvertPOST(
      new NextRequest(`http://localhost:3000/api/leads/${lead!._id}/convert`, { method: "POST", body: JSON.stringify({}) }),
      { params: Promise.resolve({ id: lead!._id.toString() }) }
    );
    expect(res.status).toBe(200);
    const updated = await Lead.findById(lead!._id);
    expect(updated?.status).toBe("won");
  });

  it("Products & POS Sales: Cost price hidden from Receptionist; Sale reduces stock, Void restores stock", async () => {
    setTestUser("receptionist", ctx);
    const prodRes = await productsGET(new NextRequest("http://localhost:3000/api/products"));
    expect(prodRes.status).toBe(200);
    const prodBody = await prodRes.json();
    for (const p of prodBody.data) {
      expect(p.cost).toBeUndefined(); // Cost hidden from receptionist!
    }

    const whey = await Product.findOne({ gymId: ctx.gymA._id, name: /Whey/ });
    const initialStock = whey!.stock;

    // Attempting to buy more than stock -> fails (400 or 422)
    const overRes = await salesPOST(
      new NextRequest("http://localhost:3000/api/sales", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: whey!._id.toString(), quantity: initialStock + 5 }],
          guestName: "Walk-in Test",
          paymentModes: [{ mode: "cash", amount: whey!.price * (initialStock + 5) }],
        }),
      })
    );
    expect(overRes.status).toBeGreaterThanOrEqual(400);

    const dashBeforeRes = await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"));
    const dashBefore = await dashBeforeRes.json();
    const beforeMonthCollection = dashBefore.data.stats.monthCollection;

    // Valid sale of quantity 2
    const saleTotal = whey!.price * 2;
    const saleRes = await salesPOST(
      new NextRequest("http://localhost:3000/api/sales", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: whey!._id.toString(), quantity: 2 }],
          guestName: "Walk-in Buyer",
          paymentModes: [{ mode: "upi", amount: saleTotal }],
        }),
      })
    );
    expect(saleRes.status).toBe(201);
    const saleBody = await saleRes.json();

    const afterSaleProd = await Product.findById(whey!._id);
    expect(afterSaleProd?.stock).toBe(initialStock - 2);

    // B-005: POS Sale writes a Payment row, shows in /api/payments, Dashboard Monthly Collection, and Daily Collection Report
    const salePayment = await Payment.findOne({ saleId: saleBody.data.id });
    expect(salePayment).toBeDefined();
    expect(salePayment?.paymentNumber).toMatch(/^RCPT-/);
    expect(salePayment?.amount).toBe(saleTotal);

    const paymentsListRes = await paymentsGET(new NextRequest("http://localhost:3000/api/payments?limit=50"));
    expect(paymentsListRes.status).toBe(200);
    const paymentsListBody = await paymentsListRes.json();
    const matchedPayment = paymentsListBody.data.find((p: { saleId?: string; invoiceNumber?: string }) => p.saleId === saleBody.data.id);
    expect(matchedPayment).toBeDefined();
    expect(matchedPayment.invoiceNumber).toBe("POS Sale");

    const dashAfterRes = await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"));
    const dashAfter = await dashAfterRes.json();
    expect(dashAfter.data.stats.monthCollection).toBe(beforeMonthCollection + saleTotal);

    const todayKey = formatDate(new Date());
    const dailyRepRes = await reportGET(new NextRequest("http://localhost:3000/api/reports/daily_collection"), {
      params: Promise.resolve({ name: "daily_collection" }),
    });
    expect(dailyRepRes.status).toBe(200);
    const dailyRepBody = await dailyRepRes.json();
    const todayRow = dailyRepBody.data.rows.find((r: { date: string; total: number }) => r.date === todayKey);
    expect(todayRow).toBeDefined();
    expect(todayRow.total).toBeGreaterThanOrEqual(saleTotal);

    // Owner voids sale -> stock restored and Payment voided, reducing Monthly Collection back to baseline
    setTestUser("owner", ctx);
    const voidRes = await saleVoidPOST(
      new NextRequest(`http://localhost:3000/api/sales/${saleBody.data.id}/void`, {
        method: "POST",
        body: JSON.stringify({ reason: "Customer returned unopened item" }),
      }),
      { params: Promise.resolve({ id: saleBody.data.id }) }
    );
    expect(voidRes.status).toBe(200);

    const afterVoidProd = await Product.findById(whey!._id);
    expect(afterVoidProd?.stock).toBe(initialStock);

    const voidedPayment = await Payment.findById(salePayment!._id);
    expect(voidedPayment?.isVoid).toBe(true);

    const dashAfterVoidRes = await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"));
    const dashAfterVoid = await dashAfterVoidRes.json();
    expect(dashAfterVoid.data.stats.monthCollection).toBe(beforeMonthCollection);
  });

  it("Branches & Payroll: Main manager sees only Main branch; Paying payroll creates salary expense and locks row", async () => {
    setTestUser("manager", ctx);
    const brRes = await branchesGET(new NextRequest("http://localhost:3000/api/branches"));
    expect(brRes.status).toBe(200);
    const brBody = await brRes.json();
    expect(brBody.data.length).toBe(1);
    expect(brBody.data[0].name).toBe("Main");

    setTestUser("owner", ctx);
    const testMonth = "2026-12";
    const payRes = await payrollGET(new NextRequest(`http://localhost:3000/api/payroll?month=${testMonth}`));
    expect(payRes.status).toBe(200);
    const payBody = await payRes.json();
    const draftRun = payBody.data.runs.find((r: { status: string; netPay: number }) => r.status === "draft" && r.netPay > 0);
    expect(draftRun).toBeDefined();

    const disburseRes = await payrollPayPOST(
      new NextRequest(`http://localhost:3000/api/payroll/${draftRun.id}/pay`, { method: "POST" }),
      { params: Promise.resolve({ id: draftRun.id }) }
    );
    expect(disburseRes.status).toBe(200);

    const lockedRun = await PayrollRun.findById(draftRun.id);
    expect(lockedRun?.status).toBe("paid");
    expect(lockedRun?.expenseId).toBeDefined();

    const salExpense = await Expense.findById(lockedRun!.expenseId);
    expect(salExpense?.category).toBe("salary");
    expect(salExpense?.amount).toBe(lockedRun!.netPay);

    // Paying again -> 409 conflict
    const secondPayRes = await payrollPayPOST(
      new NextRequest(`http://localhost:3000/api/payroll/${draftRun.id}/pay`, { method: "POST" }),
      { params: Promise.resolve({ id: draftRun.id }) }
    );
    expect(secondPayRes.status).toBe(409);
  });

  it("Member Import preview detects bad phone, duplicate in file, existing member, unknown plan & bad date without saving", async () => {
    setTestUser("owner", ctx);
    const beforeCount = await Member.countDocuments({ gymId: ctx.gymA._id });

    const req = new NextRequest("http://localhost:3000/api/members/import?preview=true", {
      method: "POST",
      body: JSON.stringify({
        rows: [
          { name: "Valid Row", phone: "9898989898", planName: "1 Month Plan", startDate: "2026-12-01" },
          { name: "Bad Phone", phone: "123", planName: "1 Month Plan" },
          { name: "Duplicate In File", phone: "9898989898", planName: "1 Month Plan" },
          { name: "Existing Phone", phone: "919010000001", planName: "1 Month Plan" },
          { name: "Unknown Plan", phone: "9898989897", planName: "NonExistentPlan" },
          { name: "Bad Date", phone: "9898989896", planName: "1 Month Plan", startDate: "not-a-date" },
          { name: "Impossible Date", phone: "9898989895", planName: "1 Month Plan", startDate: "2026-02-30" },
        ],
      }),
    });
    const res = await importPOST(req);
    expect(res.status).toBe(200);
    const body = await res.json();

    // Expect all 6 bad rows caught cleanly in preview!
    expect(body.data.validCount).toBe(1);
    expect(body.data.invalidCount).toBe(6);

    const afterCount = await Member.countDocuments({ gymId: ctx.gymA._id });
    expect(afterCount).toBe(beforeCount); // Preview saved nothing
  });

  it("Public Portal (/api/portal/[token]) returns accurate daysLeft for active, last-day, frozen, and expired memberships and rejects random tokens", async () => {
    setTestUser("anonymous", ctx);
    const validRes = await portalGET(
      new NextRequest("http://localhost:3000/api/portal/alpha_test_portal_token_t1m1_2026_1234567890abcdef"),
      { params: Promise.resolve({ token: "alpha_test_portal_token_t1m1_2026_1234567890abcdef" }) }
    );
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.data.membership.status).toBe("active");
    expect(validBody.data.membership.daysLeft).toBeGreaterThan(0);

    const plan = await Plan.findOne({ gymId: ctx.gymA._id });
    const todayStart = getStartOfDay(new Date());

    const makePortalCase = async (suffix: string, status: "active" | "frozen" | "expired", startDate: Date, endDate: Date) => {
      const rawToken = `portal_test_${suffix}_${Date.now()}`;
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const m = await Member.create({
        gymId: ctx.gymA._id,
        branchId: ctx.branchMain._id,
        memberCode: `AW-PTL-${suffix}-${Date.now()}`,
        name: `Portal ${suffix}`,
        phone: `91978${Math.floor(1000000 + Math.random() * 9000000)}`,
        portalTokenHash: tokenHash,
      });
      await Membership.create({
        gymId: ctx.gymA._id,
        branchId: ctx.branchMain._id,
        memberId: m._id,
        planId: plan!._id,
        planName: plan!.name,
        durationDays: plan!.durationDays,
        price: plan!.price,
        taxPercent: 18,
        discount: 0,
        finalAmount: plan!.price,
        startDate,
        endDate,
        status,
      });
      const res = await portalGET(new NextRequest(`http://localhost:3000/api/portal/${rawToken}`), {
        params: Promise.resolve({ token: rawToken }),
      });
      return { res, body: await res.json() };
    };

    // Last-day active membership (endDate === todayStart) -> daysLeft = 0
    const lastDayCase = await makePortalCase("lastday", "active", addDays(todayStart, -29), todayStart);
    expect(lastDayCase.res.status).toBe(200);
    expect(lastDayCase.body.data.membership.status).toBe("active");
    expect(lastDayCase.body.data.membership.daysLeft).toBe(0);

    // Frozen membership with remaining days -> preserves frozen status and positive daysLeft
    const frozenCase = await makePortalCase("frozen", "frozen", addDays(todayStart, -10), addDays(todayStart, 12));
    expect(frozenCase.res.status).toBe(200);
    expect(frozenCase.body.data.membership.status).toBe("frozen");
    expect(frozenCase.body.data.membership.daysLeft).toBe(12);

    // Expired membership -> status = expired and daysLeft = 0
    const expiredCase = await makePortalCase("expired", "active", addDays(todayStart, -35), addDays(todayStart, -5));
    expect(expiredCase.res.status).toBe(200);
    expect(expiredCase.body.data.membership.status).toBe("expired");
    expect(expiredCase.body.data.membership.daysLeft).toBe(0);

    const invalidRes = await portalGET(new NextRequest("http://localhost:3000/api/portal/invalid_token_xyz"), {
      params: Promise.resolve({ token: "invalid_token_xyz" }),
    });
    expect(invalidRes.status).toBe(404);
  });

  it("Public PAR-Q (/api/parq/[token]) handles submission once with medical risk flag, blocks second edit", async () => {
    const member = await Member.findOne({ gymId: ctx.gymA._id, isDeleted: false });
    const rawToken = crypto.randomBytes(20).toString("hex");
    await PARQForm.create({
      gymId: ctx.gymA._id,
      memberId: member!._id,
      token: rawToken,
      isCompleted: false,
      hasRisk: false,
      answers: [],
    });

    setTestUser("anonymous", ctx);
    const getRes = await parqGET(new NextRequest(`http://localhost:3000/api/parq/${rawToken}`), {
      params: Promise.resolve({ token: rawToken }),
    });
    expect(getRes.status).toBe(200);

    const submitRes = await parqPOST(
      new NextRequest(`http://localhost:3000/api/parq/${rawToken}`, {
        method: "POST",
        body: JSON.stringify({
          signatureName: "Athlete Signature",
          answers: Array.from({ length: 7 }).map((_, i) => ({
            questionIndex: i,
            answer: i === 0, // Question 0 = Yes -> hasRisk must be true
          })),
        }),
      }),
      { params: Promise.resolve({ token: rawToken }) }
    );
    expect(submitRes.status).toBe(200);

    const saved = await PARQForm.findOne({ token: rawToken });
    expect(saved?.isCompleted).toBe(true);
    expect(saved?.hasRisk).toBe(true);

    // Second edit attempt must be blocked (400)
    const editRes = await parqPOST(
      new NextRequest(`http://localhost:3000/api/parq/${rawToken}`, {
        method: "POST",
        body: JSON.stringify({
          signatureName: "Modified Signature",
          answers: Array.from({ length: 7 }).map((_, i) => ({ questionIndex: i, answer: false })),
        }),
      }),
      { params: Promise.resolve({ token: rawToken }) }
    );
    expect(editRes.status).toBe(400);
  });

  it("Upload (/api/upload) requires auth and rejects non-image payloads in JSON mode too", async () => {
    setTestUser("anonymous", ctx);
    const unauthRes = await uploadPOST(
      new NextRequest("http://localhost:3000/api/upload", {
        method: "POST",
        body: JSON.stringify({ image: "data:image/png;base64,abc", folder: "members" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    setTestUser("owner", ctx);
    const scriptPayloadRes = await uploadPOST(
      new NextRequest("http://localhost:3000/api/upload", {
        method: "POST",
        body: JSON.stringify({ image: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==", folder: "members" }),
      })
    );
    expect(scriptPayloadRes.status).toBe(422);

    const svgPayloadRes = await uploadPOST(
      new NextRequest("http://localhost:3000/api/upload", {
        method: "POST",
        body: JSON.stringify({ image: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", folder: "members" }),
      })
    );
    expect(svgPayloadRes.status).toBe(422);

    // Oversize payload (>10MB decoded)
    const oversizedBase64 = "A".repeat(14_000_000);
    const oversizeRes = await uploadPOST(
      new NextRequest("http://localhost:3000/api/upload", {
        method: "POST",
        body: JSON.stringify({ image: `data:image/png;base64,${oversizedBase64}`, folder: "members" }),
      })
    );
    expect(oversizeRes.status).toBe(422);
  });
});

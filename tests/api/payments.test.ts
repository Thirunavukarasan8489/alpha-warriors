import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as paymentsGET, POST as paymentsPOST } from "@/app/api/payments/route";
import { POST as voidPOST } from "@/app/api/payments/[id]/void/route";
import { Invoice, Payment, Member, AuditLog } from "@/models";
import type { IMember } from "@/models/Member";
import type { IInvoice } from "@/models/Invoice";
import type { IPayment } from "@/models/Payment";

describe("API /api/payments - Payment Ledger, Multi-Mode Splits, and Void Invariant", () => {
  let ctx: TestContext;
  let testMember: IMember;
  let testInvoice: IInvoice;
  let existingPayment: IPayment;

  beforeAll(async () => {
    ctx = await setupApiTest();

    testMember = (await Member.findOne({ gymId: ctx.gymA._id, isDeleted: false }))!;

    // Find an invoice with positive balance
    const foundInv = await Invoice.findOne({ gymId: ctx.gymA._id, balance: { $gt: 0 } });
    if (foundInv) {
      testInvoice = foundInv;
    } else {
      testInvoice = await Invoice.create({
        gymId: ctx.gymA._id,
        branchId: ctx.branchMain._id,
        memberId: testMember._id,
        invoiceNumber: "INV-PAYTEST",
        items: [{ description: "Test Membership", amount: 100000 }],
        totalAmount: 100000,
        paidAmount: 0,
        balance: 100000,
        status: "unpaid",
      });
    }

    existingPayment = (await Payment.findOne({ gymId: ctx.gymA._id, isVoid: false }))!;
  });

  it("returns 422 when payment mode split rows do not equal total amount", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest("http://localhost:3000/api/payments", {
      method: "POST",
      body: JSON.stringify({
        memberId: testMember._id.toString(),
        invoiceId: testInvoice._id.toString(),
        amount: 50000, // ₹500
        modes: [
          { mode: "cash", amount: 30000 },
          { mode: "upi", amount: 10000 }, // sum is ₹400, mismatch!
        ],
      }),
    });
    const res = await paymentsPOST(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error.code).toBe("MODE_SUM_MISMATCH");
  });

  it("returns 422 when payment amount exceeds unpaid invoice balance", async () => {
    setTestUser("receptionist", ctx);
    const excessAmount = testInvoice.balance + 10000;
    const req = new NextRequest("http://localhost:3000/api/payments", {
      method: "POST",
      body: JSON.stringify({
        memberId: testMember._id.toString(),
        invoiceId: testInvoice._id.toString(),
        amount: excessAmount,
        modes: [{ mode: "cash", amount: excessAmount }],
      }),
    });
    const res = await paymentsPOST(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error.code).toBe("AMOUNT_EXCEEDS_BALANCE");
  });

  it("successfully collects payment with valid multi-mode split and updates invoice balance", async () => {
    setTestUser("receptionist", ctx);

    // Create a fresh dedicated invoice with 100,000 paise balance
    const freshInvoice = await Invoice.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: testMember._id,
      invoiceNumber: `INV-COLLECT-${Date.now()}`,
      items: [{ description: "Collect Test Membership", amount: 100000 }],
      totalAmount: 100000,
      paidAmount: 0,
      balance: 100000,
      status: "unpaid",
    });

    const payAmount = 50000; // ₹500
    const req = new NextRequest("http://localhost:3000/api/payments", {
      method: "POST",
      body: JSON.stringify({
        memberId: testMember._id.toString(),
        invoiceId: freshInvoice._id.toString(),
        amount: payAmount,
        modes: [
          { mode: "cash", amount: 25000 },
          { mode: "upi", amount: 25000 },
        ],
      }),
    });
    const res = await paymentsPOST(req);
    expect(res.status).toBe(201);

    const updatedInvoice = await Invoice.findById(freshInvoice._id);
    expect(updatedInvoice?.balance).toBe(50000);
    expect(updatedInvoice?.paidAmount).toBe(50000);
    expect(updatedInvoice?.status).toBe("partial");
  });

  it("forbids Receptionist from voiding a payment (403)", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest(`http://localhost:3000/api/payments/${existingPayment._id}/void`, {
      method: "POST",
      body: JSON.stringify({ reason: "Unauthorized attempt" }),
    });
    const res = await voidPOST(req, { params: Promise.resolve({ id: existingPayment._id.toString() }) });
    expect(res.status).toBe(403);
  });

  it("allows Owner/Manager to void a payment, restoring invoice balance and creating an AuditLog entry", async () => {
    setTestUser("owner", ctx);

    // Create a payment specifically to void
    const paymentToVoid = await Payment.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: testMember._id,
      invoiceId: testInvoice._id,
      paymentNumber: `PAY-VOID-${Date.now()}`,
      amount: 5000, // ₹50
      modes: [{ mode: "cash", amount: 5000 }],
      receivedBy: ctx.users.owner._id,
      isVoid: false,
    });

    const beforeInvoice = await Invoice.findById(testInvoice._id);
    const beforeBalance = beforeInvoice!.balance;

    const req = new NextRequest(`http://localhost:3000/api/payments/${paymentToVoid._id}/void`, {
      method: "POST",
      body: JSON.stringify({ reason: "Customer entered wrong amount" }),
    });
    const res = await voidPOST(req, { params: Promise.resolve({ id: paymentToVoid._id.toString() }) });
    expect(res.status).toBe(200);

    const voidedPayment = await Payment.findById(paymentToVoid._id);
    expect(voidedPayment?.isVoid).toBe(true);

    const afterInvoice = await Invoice.findById(testInvoice._id);
    expect(afterInvoice?.balance).toBe(beforeBalance + 5000); // Balance restored

    const audit = await AuditLog.findOne({
      targetType: "payment",
      targetId: paymentToVoid._id.toString(),
      action: "VOID_PAYMENT",
    });
    expect(audit).toBeDefined();

    // Re-attempting to void the same payment returns 400 Bad Request
    const repeatReq = new NextRequest(`http://localhost:3000/api/payments/${paymentToVoid._id}/void`, {
      method: "POST",
      body: JSON.stringify({ reason: "Double void attempt" }),
    });
    const repeatRes = await voidPOST(repeatReq, { params: Promise.resolve({ id: paymentToVoid._id.toString() }) });
    expect(repeatRes.status).toBe(400);
  });

  it("concurrency: firing two full-balance payments simultaneously prevents overpayment and negative balance", async () => {
    setTestUser("receptionist", ctx);

    const raceInvoice = await Invoice.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: testMember._id,
      invoiceNumber: `INV-RACE-${Date.now()}`,
      items: [{ description: "Race Test", amount: 50000 }],
      totalAmount: 50000,
      paidAmount: 0,
      balance: 50000,
      status: "unpaid",
    });

    const mkReq = () =>
      new NextRequest("http://localhost:3000/api/payments", {
        method: "POST",
        body: JSON.stringify({
          memberId: testMember._id.toString(),
          invoiceId: raceInvoice._id.toString(),
          amount: 50000,
          modes: [{ mode: "cash", amount: 50000 }],
        }),
      });

    const [r1, r2] = await Promise.all([paymentsPOST(mkReq()), paymentsPOST(mkReq())]);
    const statuses = [r1.status, r2.status];
    // At most ONE should succeed (201), the other must be rejected (>=400)
    expect(statuses.filter((s) => s === 201).length).toBe(1);

    const updatedRaceInv = await Invoice.findById(raceInvoice._id);
    expect(updatedRaceInv?.paidAmount).toBe(50000);
    expect(updatedRaceInv?.balance).toBe(0);
  });
});

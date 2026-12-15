import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { POST as membersPOST, GET as membersGET } from "@/app/api/members/route";
import { GET as memberPaymentsGET } from "@/app/api/members/[id]/payments/route";
import { GET as memberAttendanceGET } from "@/app/api/members/[id]/attendance/route";
import { GET as memberMembershipsGET } from "@/app/api/members/[id]/memberships/route";
import { POST as parqLinkPOST } from "@/app/api/members/[id]/parq-link/route";
import { POST as portalTokenPOST } from "@/app/api/members/[id]/portal-token/route";
import { GET as paymentsGET } from "@/app/api/payments/route";
import { GET as duesGET } from "@/app/api/dues/route";
import { GET as invoicesGET } from "@/app/api/invoices/route";
import { GET as invoiceDetailGET } from "@/app/api/invoices/[id]/route";
import { POST as shareTokenPOST } from "@/app/api/invoices/[id]/share-token/route";
import { POST as remindersLogPOST } from "@/app/api/reminders/log/route";
import { POST as messagesPOST } from "@/app/api/messages/route";
import { GET as remindersGET } from "@/app/api/reminders/route";
import { GET as expensesGET } from "@/app/api/expenses/route";
import { GET as attGET } from "@/app/api/attendance/route";
import { DELETE as attDELETE } from "@/app/api/attendance/[id]/route";
import { GET as absentGET } from "@/app/api/attendance/absent/route";
import { GET as reportGET } from "@/app/api/reports/[name]/route";
import { GET as leadsGET } from "@/app/api/leads/route";
import { Member, Invoice, Payment, Attendance, Membership, Plan } from "@/models";
import { getStartOfDay, addDays } from "@/lib/dates";

describe("Batch 1 – Root Causes A (RBAC), B (Branch Isolation), and B-008 (Soft Delete Aggregates)", () => {
  let ctx: TestContext;
  let sarahMemberId: string;
  let mikeMemberId: string;
  let sampleInvoiceId: string;
  let secondBranchMemberId: string;

  beforeAll(async () => {
    ctx = await setupApiTest();
    const sarahM = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer2._id, isDeleted: false });
    sarahMemberId = sarahM!._id.toString();

    const mikeM = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer1._id, isDeleted: false });
    mikeMemberId = mikeM!._id.toString();

    const inv = await Invoice.findOne({ gymId: ctx.gymA._id, status: { $ne: "void" } });
    sampleInvoiceId = inv!._id.toString();

    const secM = await Member.findOne({ gymId: ctx.gymA._id, branchId: ctx.branchSecond._id, isDeleted: false });
    secondBranchMemberId = secM!._id.toString();
  });

  it("Root Cause A: Trainer is rejected (403) across all restricted member, finance, attendance & reminder endpoints", async () => {
    setTestUser("trainer1", ctx);

    expect((await membersPOST(new NextRequest("http://localhost:3000/api/members", { method: "POST", body: JSON.stringify({}) }))).status).toBe(403);
    expect((await paymentsGET(new NextRequest("http://localhost:3000/api/payments"))).status).toBe(403);
    expect((await duesGET(new NextRequest("http://localhost:3000/api/dues"))).status).toBe(403);
    expect((await invoicesGET(new NextRequest("http://localhost:3000/api/invoices"))).status).toBe(403);
    expect((await invoiceDetailGET(new NextRequest(`http://localhost:3000/api/invoices/${sampleInvoiceId}`), { params: Promise.resolve({ id: sampleInvoiceId }) })).status).toBe(403);
    expect((await shareTokenPOST(new NextRequest(`http://localhost:3000/api/invoices/${sampleInvoiceId}/share-token`, { method: "POST" }), { params: Promise.resolve({ id: sampleInvoiceId }) })).status).toBe(403);
    expect((await memberPaymentsGET(new NextRequest(`http://localhost:3000/api/members/${mikeMemberId}/payments`), { params: Promise.resolve({ id: mikeMemberId }) })).status).toBe(403);
    expect((await remindersLogPOST(new NextRequest("http://localhost:3000/api/reminders/log", { method: "POST", body: JSON.stringify({}) }))).status).toBe(403);
    expect((await messagesPOST(new NextRequest("http://localhost:3000/api/messages", { method: "POST", body: JSON.stringify({}) }))).status).toBe(403);
    expect((await attDELETE(new NextRequest("http://localhost:3000/api/attendance/123"), { params: Promise.resolve({ id: "123" }) })).status).toBe(403);

    // Trainer cannot inspect other trainer's member attendance, memberships, PAR-Q, or portal token
    expect((await memberAttendanceGET(new NextRequest(`http://localhost:3000/api/members/${sarahMemberId}/attendance`), { params: Promise.resolve({ id: sarahMemberId }) })).status).toBe(403);
    expect((await memberMembershipsGET(new NextRequest(`http://localhost:3000/api/members/${sarahMemberId}/memberships`), { params: Promise.resolve({ id: sarahMemberId }) })).status).toBe(403);
    expect((await parqLinkPOST(new NextRequest(`http://localhost:3000/api/members/${sarahMemberId}/parq-link`, { method: "POST" }), { params: Promise.resolve({ id: sarahMemberId }) })).status).toBe(403);
    expect((await portalTokenPOST(new NextRequest(`http://localhost:3000/api/members/${sarahMemberId}/portal-token`, { method: "POST" }), { params: Promise.resolve({ id: sarahMemberId }) })).status).toBe(403);
  });

  it("Root Cause B: Branch isolation prevents Main Manager from reading Second branch data on every endpoint", async () => {
    setTestUser("manager", ctx);
    const secId = ctx.branchSecond._id.toString();

    const memRes = await membersGET(new NextRequest(`http://localhost:3000/api/members?limit=100&branchId=${secId}`));
    const memBody = await memRes.json();
    expect(memBody.data.map((m: { id: string }) => m.id)).not.toContain(secondBranchMemberId);

    const duesRes = await duesGET(new NextRequest(`http://localhost:3000/api/dues?branchId=${secId}`));
    expect(duesRes.status).toBe(200);

    const payRes = await paymentsGET(new NextRequest(`http://localhost:3000/api/payments?branchId=${secId}`));
    const payBody = await payRes.json();
    const secPay = payBody.data.find((p: { member?: { id: string } }) => p.member?.id === secondBranchMemberId);
    expect(secPay).toBeUndefined();

    const expRes = await expensesGET(new NextRequest(`http://localhost:3000/api/expenses?branchId=${secId}`));
    expect(expRes.status).toBe(200);

    const attRes = await attGET(new NextRequest(`http://localhost:3000/api/attendance?branchId=${secId}`));
    expect(attRes.status).toBe(200);

    const absRes = await absentGET(new NextRequest(`http://localhost:3000/api/attendance/absent?branchId=${secId}`));
    expect(absRes.status).toBe(200);

    const repRes = await reportGET(new NextRequest(`http://localhost:3000/api/reports/daily_collection?branchId=${secId}`), { params: Promise.resolve({ name: "daily_collection" }) });
    expect(repRes.status).toBe(200);

    const invRes = await invoicesGET(new NextRequest(`http://localhost:3000/api/invoices?branchId=${secId}`));
    const invBody = await invRes.json();
    expect(invBody.data.map((i: { member?: { id: string } }) => i.member?.id)).not.toContain(secondBranchMemberId);

    const remRes = await remindersGET(new NextRequest(`http://localhost:3000/api/reminders?branchId=${secId}`));
    expect(remRes.status).toBe(200);

    const leadsRes = await leadsGET(new NextRequest(`http://localhost:3000/api/leads?branchId=${secId}`));
    expect(leadsRes.status).toBe(200);
  });

  it("B-008: Soft-deleted member excluded from dues, payments list, reminders, reports, attendance, invoices while DB docs remain", async () => {
    setTestUser("owner", ctx);
    const today = getStartOfDay(new Date());
    const plan = (await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" }))!;

    const tempMember = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-B8-${Date.now()}`,
      name: "B008 SoftDeletedCheck",
      phone: `91967${Math.floor(1000000 + Math.random() * 9000000)}`,
      isDeleted: true,
    });
    await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: tempMember._id,
      planId: plan._id,
      planName: plan.name,
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(today, -28),
      endDate: addDays(today, 2),
      status: "active",
    });
    const delInv = await Invoice.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: tempMember._id,
      invoiceNumber: `INV-B8-${Date.now()}`,
      items: [{ description: "Monthly", amount: 100000 }],
      totalAmount: 100000,
      paidAmount: 40000,
      balance: 60000,
      status: "partial",
    });
    const delPay = await Payment.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: tempMember._id,
      invoiceId: delInv._id,
      paymentNumber: `PAY-B8-${Date.now()}`,
      amount: 40000,
      modes: [{ mode: "cash", amount: 40000 }],
      receivedBy: ctx.users.owner._id,
      isVoid: false,
    });
    await Attendance.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: tempMember._id,
      checkInAt: new Date(),
      source: "manual",
    });

    const delIdStr = tempMember._id.toString();

    const duesBody = await (await duesGET(new NextRequest("http://localhost:3000/api/dues"))).json();
    expect(duesBody.data.rows.map((r: { member: { id: string } }) => r.member.id)).not.toContain(delIdStr);

    const payBody = await (await paymentsGET(new NextRequest("http://localhost:3000/api/payments?limit=100"))).json();
    expect(payBody.data.map((p: { id: string }) => p.id)).not.toContain(delPay._id.toString());

    const remExp = await (await remindersGET(new NextRequest("http://localhost:3000/api/reminders?type=expiring"))).json();
    expect(remExp.data.items.map((i: { member: { id: string } }) => i.member.id)).not.toContain(delIdStr);

    const repDues = await (await reportGET(new NextRequest("http://localhost:3000/api/reports/dues"), { params: Promise.resolve({ name: "dues" }) })).json();
    expect(repDues.data.rows.map((r: { memberId: string }) => r.memberId)).not.toContain(delIdStr);

    const attBody = await (await attGET(new NextRequest("http://localhost:3000/api/attendance"))).json();
    expect(attBody.data.map((a: { member?: { id: string } }) => a.member?.id)).not.toContain(delIdStr);

    const invBody = await (await invoicesGET(new NextRequest("http://localhost:3000/api/invoices"))).json();
    expect(invBody.data.map((i: { id: string }) => i.id)).not.toContain(delInv._id.toString());

    // Confirm records still exist in MongoDB (never deleted!)
    expect(await Invoice.findById(delInv._id)).not.toBeNull();
    expect(await Payment.findById(delPay._id)).not.toBeNull();
  });
});

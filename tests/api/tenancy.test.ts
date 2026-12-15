import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as memberDetailGET } from "@/app/api/members/[id]/route";
import { GET as invoiceDetailGET } from "@/app/api/invoices/[id]/route";
import { GET as plansGET } from "@/app/api/plans/route";
import { Member, Invoice, Plan } from "@/models";

describe("API Multi-Tenancy Isolation - Gym A vs Gym B Isolation Verification", () => {
  let ctx: TestContext;
  let gymBMemberId: string;
  let gymBInvoiceId: string;

  beforeAll(async () => {
    ctx = await setupApiTest();

    const memberB = await Member.findOne({ gymId: ctx.gymB._id });
    gymBMemberId = memberB!._id.toString();

    const invoiceB = await Invoice.findOne({ gymId: ctx.gymB._id });
    gymBInvoiceId = invoiceB!._id.toString();
  });

  it("Gym A Owner cannot access Gym B Member by ID (returns 404 Not Found)", async () => {
    setTestUser("owner", ctx); // Signed in as Gym A owner
    const req = new NextRequest(`http://localhost:3000/api/members/${gymBMemberId}`);
    const res = await memberDetailGET(req, { params: Promise.resolve({ id: gymBMemberId }) });
    expect(res.status).toBe(404);
  });

  it("Gym A Owner cannot access Gym B Invoice by ID (returns 404 Not Found)", async () => {
    setTestUser("owner", ctx); // Signed in as Gym A owner
    const req = new NextRequest(`http://localhost:3000/api/invoices/${gymBInvoiceId}`);
    const res = await invoiceDetailGET(req, { params: Promise.resolve({ id: gymBInvoiceId }) });
    expect(res.status).toBe(404);
  });

  it("Client cannot override gymId via query parameter injection (?gymId=...)", async () => {
    setTestUser("owner", ctx); // Signed in as Gym A owner
    // Attempt to inject Gym B's gymId in query
    const req = new NextRequest(`http://localhost:3000/api/plans?gymId=${ctx.gymB._id}`);
    const res = await plansGET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);

    // Should return Gym A's plans only
    expect(names).toContain("1 Month Plan");
    // Must NEVER return Gym B's plan
    expect(names).not.toContain("Gym B Basic");
  });

  it("Gym B Owner sees only Gym B data and zero Gym A records", async () => {
    setTestUser("gymBOwner", ctx); // Signed in as Gym B owner
    const req = new NextRequest("http://localhost:3000/api/plans");
    const res = await plansGET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);

    expect(names).toContain("Gym B Basic");
    expect(names).not.toContain("1 Month Plan");
  });
});

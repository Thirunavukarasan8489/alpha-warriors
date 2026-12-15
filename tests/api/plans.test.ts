import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET, POST } from "@/app/api/plans/route";

describe("API /api/plans - Plan Management, Role Gates, and Admission Fee Rules", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("returns 401 Unauthorized when no auth cookie is present", async () => {
    setTestUser("anonymous", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns 401 Unauthorized when auth token is tampered", async () => {
    setTestUser("tampered", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("lists active plans for Owner and Manager, hiding inactive plans by default", async () => {
    setTestUser("owner", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(6);

    // Verify "Old Plan" (inactive) is not included by default
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).not.toContain("Old Plan");

    // Verify 1 Month plan has admission fee, others do not
    const oneMonth = body.data.find((p: { name: string; admissionFee: number }) => p.name === "1 Month Plan");
    expect(oneMonth).toBeDefined();
    expect(oneMonth.admissionFee).toBe(120000); // ₹1,200

    const threeMonths = body.data.find((p: { name: string; admissionFee: number }) => p.name === "3 Months Plan");
    expect(threeMonths).toBeDefined();
    expect(threeMonths.admissionFee).toBe(0);
  });

  it("allows includeInactive=true for administrative view", async () => {
    setTestUser("manager", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans?includeInactive=true");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("Old Plan");
  });

  it("forbids Receptionist from creating a plan (403)", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans", {
      method: "POST",
      body: JSON.stringify({
        name: "Unauthorized Plan",
        durationDays: 30,
        price: 150000,
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("forbids Trainer from creating a plan (403)", async () => {
    setTestUser("trainer1", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans", {
      method: "POST",
      body: JSON.stringify({
        name: "Trainer Plan",
        durationDays: 30,
        price: 150000,
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("strictly rejects creating a plan named 'Admission' with 422 Validation Error", async () => {
    setTestUser("owner", ctx);
    const req = new NextRequest("http://localhost:3000/api/plans", {
      method: "POST",
      body: JSON.stringify({
        name: "Admission",
        durationDays: 30,
        price: 120000,
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error.message).toMatch(/admission is not a separate plan/i);
  });

  it("enforces admission fee strictly to 30-day / monthly plans only", async () => {
    setTestUser("owner", ctx);
    // Attempting to set admission fee on a 90-day plan
    const req = new NextRequest("http://localhost:3000/api/plans", {
      method: "POST",
      body: JSON.stringify({
        name: "Special Quarterly Pack",
        durationDays: 90,
        price: 300000,
        admissionFee: 50000, // should be zeroed out
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.admissionFee).toBe(0); // Ignored for non-monthly plan
  });
});

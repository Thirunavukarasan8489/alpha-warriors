import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as staffGET, POST as staffPOST } from "@/app/api/staff/route";
import { DELETE as staffDELETE } from "@/app/api/staff/[id]/route";
import { POST as resetPasswordPOST } from "@/app/api/staff/[id]/reset-password/route";
import { User, AuditLog } from "@/models";

describe("API /api/staff - Staff Hierarchy, Role Assignment, and Deletion Safeguards", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("forbids Receptionist from creating staff (403)", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest("http://localhost:3000/api/staff", {
      method: "POST",
      body: JSON.stringify({
        name: "Unauthorized Staff",
        phone: "919000000888",
        role: "trainer",
      }),
    });
    const res = await staffPOST(req);
    expect(res.status).toBe(403);
  });

  it("forbids Manager from creating an Owner or another Manager", async () => {
    setTestUser("manager", ctx);

    // Attempting to create an Owner
    const req1 = new NextRequest("http://localhost:3000/api/staff", {
      method: "POST",
      body: JSON.stringify({
        name: "Second Owner",
        phone: "919000000887",
        role: "owner",
      }),
    });
    const res1 = await staffPOST(req1);
    expect(res1.status).toBe(403);

    // Attempting to create a Manager
    const req2 = new NextRequest("http://localhost:3000/api/staff", {
      method: "POST",
      body: JSON.stringify({
        name: "Peer Manager",
        phone: "919000000886",
        role: "manager",
      }),
    });
    const res2 = await staffPOST(req2);
    expect(res2.status).toBe(403);
  });

  it("forbids Manager from deleting another Manager or the Owner", async () => {
    setTestUser("manager", ctx);

    // Attempting to delete Owner
    const req1 = new NextRequest(`http://localhost:3000/api/staff/${ctx.users.owner._id}`);
    const res1 = await staffDELETE(req1, { params: Promise.resolve({ id: ctx.users.owner._id.toString() }) });
    expect(res1.status).toBe(403);

    // Attempting to delete peer Manager
    const req2 = new NextRequest(`http://localhost:3000/api/staff/${ctx.users.manager2._id}`);
    const res2 = await staffDELETE(req2, { params: Promise.resolve({ id: ctx.users.manager2._id.toString() }) });
    expect(res2.status).toBe(403);
  });

  it("forbids Owner from deleting their own account", async () => {
    setTestUser("owner", ctx);
    const req = new NextRequest(`http://localhost:3000/api/staff/${ctx.users.owner._id}`);
    const res = await staffDELETE(req, { params: Promise.resolve({ id: ctx.users.owner._id.toString() }) });
    expect(res.status).toBe(403);
  });

  it("resets staff password: generates temporary password and writes AuditLog entry", async () => {
    setTestUser("owner", ctx);
    const req = new NextRequest(`http://localhost:3000/api/staff/${ctx.users.trainer1._id}/reset-password`, {
      method: "POST",
    });
    const res = await resetPasswordPOST(req, { params: Promise.resolve({ id: ctx.users.trainer1._id.toString() }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.oneTimePassword).toBeDefined();

    const audit = await AuditLog.findOne({
      targetType: "user",
      targetId: ctx.users.trainer1._id.toString(),
      action: "RESET_STAFF_PASSWORD",
    });
    expect(audit).toBeDefined();
  });
});

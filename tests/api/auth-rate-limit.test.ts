import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, TestContext } from "./setup";
import { POST as loginPOST } from "@/app/api/auth/login/route";

describe("Batch 3 (B-013): Login Rate Limiter & Phone Normalization", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("allows 12 sequential valid logins without triggering 429 rate limiting, and supports trunk-0 / +91 phone formats", async () => {
    for (let i = 0; i < 12; i++) {
      const phoneFormat =
        i % 3 === 0 ? "919000000001" : i % 3 === 1 ? "09000000001" : "+91 90000-00001";
      const res = await loginPOST(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.10" },
          body: JSON.stringify({
            phoneOrEmail: phoneFormat,
            password: process.env.TEST_DEFAULT_PASS || "Test@1234",
          }),
        })
      );
      expect(res.status).toBe(200);
    }
    expect(ctx.users.owner).toBeDefined();
  });

  it("locks out after 10 consecutive failed password attempts on the same identifier with 429 RATE_LIMITED", async () => {
    const targetPhone = `919988${Math.floor(100000 + Math.random() * 900000)}`;
    const attackerIp = "203.0.113.77";

    for (let i = 0; i < 10; i++) {
      const failRes = await loginPOST(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "x-forwarded-for": attackerIp },
          body: JSON.stringify({
            phoneOrEmail: targetPhone,
            password: "WrongPassword123",
          }),
        })
      );
      expect(failRes.status).toBe(401);
    }

    const blockedRes = await loginPOST(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": attackerIp },
        body: JSON.stringify({
          phoneOrEmail: targetPhone,
          password: "WrongPassword123",
        }),
      })
    );
    expect(blockedRes.status).toBe(429);
  });
});

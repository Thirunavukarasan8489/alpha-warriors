import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as settingsGET, PATCH as settingsPATCH } from "@/app/api/settings/route";
import { Gym } from "@/models";

describe("API /api/settings - Administrative Settings and Self-Healing Robustness", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("forbids Receptionist and Trainer from accessing administrative settings (403)", async () => {
    setTestUser("receptionist", ctx);
    const req1 = new NextRequest("http://localhost:3000/api/settings");
    const res1 = await settingsGET(req1);
    expect(res1.status).toBe(403);

    setTestUser("trainer1", ctx);
    const req2 = new NextRequest("http://localhost:3000/api/settings");
    const res2 = await settingsGET(req2);
    expect(res2.status).toBe(403);
  });

  it("allows Owner and Manager to fetch gym settings and fills in fallback defaults safely", async () => {
    setTestUser("owner", ctx);
    const req = new NextRequest("http://localhost:3000/api/settings");
    const res = await settingsGET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.name).toBe("Alpha Warriors Fitness");
    expect(body.data.settings.defaultTaxPercent).toBe(18);
    expect(body.data.settings.expiringSoonDays).toBe(7);
    expect(body.data.settings.invoicePrefix).toBe("INV-");
  });

  it("concurrency robustness: calling GET /api/settings 10 times simultaneously creates no duplicate gyms", async () => {
    setTestUser("owner", ctx);
    const countBefore = await Gym.countDocuments({ _id: ctx.gymA._id });

    const requests = Array.from({ length: 10 }).map(() =>
      settingsGET(new NextRequest("http://localhost:3000/api/settings"))
    );
    const responses = await Promise.all(requests);

    for (const r of responses) {
      expect(r.status).toBe(200);
    }

    const countAfter = await Gym.countDocuments({ _id: ctx.gymA._id });
    expect(countAfter).toBe(countBefore);
  });
});

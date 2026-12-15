import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { POST as loginPOST } from "@/app/api/auth/login/route";
import { GET as meGET, PATCH as mePATCH } from "@/app/api/auth/me/route";

describe("API /api/auth - Login, Credentials, Rate Limiting, and User Profile", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("returns 401 with generic message for non-existent phone number", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        phoneOrEmail: "919999999999",
        password: "Test@1234",
      }),
    });
    const res = await loginPOST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.message).toMatch(/invalid phone\/email or password/i);
  });

  it("returns 401 with same generic message for existing user with wrong password", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        phoneOrEmail: "919000000001",
        password: "IncorrectPassword!",
      }),
    });
    const res = await loginPOST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.message).toMatch(/invalid phone\/email or password/i);
  });

  it("returns 403 Forbidden when deactivated user attempts to login", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        phoneOrEmail: "919000000005", // Deactivated receptionist
        password: "Test@1234",
      }),
    });
    const res = await loginPOST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("ACCOUNT_DEACTIVATED");
  });

  it("successfully signs in active owner with valid credentials", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        phoneOrEmail: "919000000001",
        password: "Test@1234",
      }),
    });
    const res = await loginPOST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.user.role).toBe("owner");
    expect(body.data.user.phone).toBe("919000000001");
  });

  it("GET /api/auth/me returns current session details across all roles", async () => {
    // Owner
    setTestUser("owner", ctx);
    const ownerRes = await meGET();
    expect(ownerRes.status).toBe(200);
    const ownerBody = await ownerRes.json();
    expect(ownerBody.data.user.role).toBe("owner");

    // Trainer
    setTestUser("trainer1", ctx);
    const trainerRes = await meGET();
    expect(trainerRes.status).toBe(200);
    const trainerBody = await trainerRes.json();
    expect(trainerBody.data.user.role).toBe("trainer");
  });

  it("PATCH /api/auth/me allows updating personal profile (name, photo)", async () => {
    setTestUser("trainer1", ctx);
    const req = new NextRequest("http://localhost:3000/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({
        name: "Coach Mike Updated",
        photo: "https://example.com/coach.jpg",
      }),
    });
    const res = await mePATCH(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe("Coach Mike Updated");
    expect(body.data.photo).toBe("https://example.com/coach.jpg");
    // Verify role was not changed
    expect(body.data.role).toBe("trainer");
  });

  it("PATCH /api/auth/me rejects invalid input (<2 characters)", async () => {
    setTestUser("trainer1", ctx);
    const req = new NextRequest("http://localhost:3000/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({
        name: "A",
      }),
    });
    const res = await mePATCH(req);
    expect(res.status).toBe(422);
  });
});

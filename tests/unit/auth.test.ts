import { describe, it, expect, vi } from "vitest";
import {
  hashPassword,
  comparePassword,
  signSession,
  verifySession,
  setSessionCookie,
  getSession,
  clearSessionCookie,
  COOKIE_NAME,
} from "@/lib/auth";

interface CookieEntry {
  name?: string;
  value: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  path?: string;
}

const cookieMap = new Map<string, CookieEntry>();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => cookieMap.get(name),
    set: (nameOrObj: string | CookieEntry, value?: string, opts?: Record<string, unknown>) => {
      if (typeof nameOrObj === "object") {
        if (nameOrObj.name) cookieMap.set(nameOrObj.name, nameOrObj);
      } else {
        cookieMap.set(nameOrObj, { value: value || "", ...(opts || {}) });
      }
    },
    delete: (name: string) => {
      cookieMap.delete(name);
    },
  })),
}));

describe("lib/auth - JWT session signing and bcrypt hashing", () => {
  it("hashes password and verifies successfully", async () => {
    const raw = "Test@1234";
    const hashed = await hashPassword(raw);
    expect(hashed).not.toBe(raw);
    expect(hashed.startsWith("$2")).toBe(true);

    const isMatch = await comparePassword(raw, hashed);
    expect(isMatch).toBe(true);

    const isWrong = await comparePassword("WrongPassword", hashed);
    expect(isWrong).toBe(false);
  });

  it("signs and verifies JWT session payload", async () => {
    const payload = {
      userId: "6af7a735ff95371453016c63",
      gymId: "6af7a734ff95371453016c5f",
      branchId: "6af7a734ff95371453016c61",
      role: "owner" as const,
      name: "Thirunavukarasan",
      phone: "918489902902",
    };

    const token = await signSession(payload);
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3);

    const decoded = await verifySession(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe(payload.userId);
    expect(decoded?.gymId).toBe(payload.gymId);
    expect(decoded?.role).toBe(payload.role);
  });

  it("returns null for tampered or invalid JWT tokens", async () => {
    expect(await verifySession("invalid.token.here")).toBeNull();
    expect(await verifySession("")).toBeNull();
  });

  it("handles cookie operations: setSessionCookie, getSession, and clearSessionCookie", async () => {
    const payload = {
      userId: "6af7a735ff95371453016c63",
      gymId: "6af7a734ff95371453016c5f",
      branchId: "6af7a734ff95371453016c61",
      role: "owner" as const,
      name: "Thirunavukarasan",
      phone: "918489902902",
    };

    const token = await setSessionCookie(payload);
    expect(token).toBeDefined();
    expect(cookieMap.has(COOKIE_NAME)).toBe(true);

    const session = await getSession();
    expect(session).not.toBeNull();
    expect(session?.userId).toBe(payload.userId);

    await clearSessionCookie();
    expect(cookieMap.has(COOKIE_NAME)).toBe(false);

    const emptySession = await getSession();
    expect(emptySession).toBeNull();
  });
});

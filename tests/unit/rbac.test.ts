import { describe, it, expect, vi } from "vitest";
import {
  ROLE_LEVELS,
  hasMinimumRole,
  canManagePlans,
  canManageStaff,
  canDeleteMember,
  canVoidPayments,
  canViewFinancialReports,
  canExecuteMembershipAction,
  requireAuth,
  Role,
} from "@/lib/rbac";
import * as authModule from "@/lib/auth";

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof authModule>("@/lib/auth");
  return {
    ...actual,
    getSession: vi.fn(),
  };
});

describe("lib/rbac - Role Hierarchy and Permission Gates", () => {
  it("enforces strict role rank hierarchy", () => {
    expect(ROLE_LEVELS.owner).toBeGreaterThan(ROLE_LEVELS.manager);
    expect(ROLE_LEVELS.manager).toBeGreaterThan(ROLE_LEVELS.receptionist);
    expect(ROLE_LEVELS.receptionist).toBeGreaterThan(ROLE_LEVELS.trainer);
    expect(ROLE_LEVELS.trainer).toBeGreaterThan(ROLE_LEVELS.member);
  });

  it("evaluates hasMinimumRole accurately", () => {
    expect(hasMinimumRole("owner", "manager")).toBe(true);
    expect(hasMinimumRole("manager", "manager")).toBe(true);
    expect(hasMinimumRole("receptionist", "manager")).toBe(false);
    expect(hasMinimumRole("trainer", "receptionist")).toBe(false);
    expect(hasMinimumRole("trainer", "trainer")).toBe(true);
  });

  it("restricts plan management to owner and manager", () => {
    expect(canManagePlans("owner")).toBe(true);
    expect(canManagePlans("manager")).toBe(true);
    expect(canManagePlans("receptionist")).toBe(false);
    expect(canManagePlans("trainer")).toBe(false);
    expect(canManagePlans("member")).toBe(false);
  });

  it("restricts staff management to owner and manager", () => {
    expect(canManageStaff("owner")).toBe(true);
    expect(canManageStaff("manager")).toBe(true);
    expect(canManageStaff("receptionist")).toBe(false);
    expect(canManageStaff("trainer")).toBe(false);
  });

  it("restricts soft member deletion to owner and manager", () => {
    expect(canDeleteMember("owner")).toBe(true);
    expect(canDeleteMember("manager")).toBe(true);
    expect(canDeleteMember("receptionist")).toBe(false);
    expect(canDeleteMember("trainer")).toBe(false);
  });

  it("restricts voiding payments to owner and manager", () => {
    expect(canVoidPayments("owner")).toBe(true);
    expect(canVoidPayments("manager")).toBe(true);
    expect(canVoidPayments("receptionist")).toBe(false);
    expect(canVoidPayments("trainer")).toBe(false);
  });

  it("restricts financial and profit reports to owner and manager", () => {
    expect(canViewFinancialReports("owner")).toBe(true);
    expect(canViewFinancialReports("manager")).toBe(true);
    expect(canViewFinancialReports("receptionist")).toBe(false);
    expect(canViewFinancialReports("trainer")).toBe(false);
  });

  it("controls membership lifecycle actions correctly", () => {
    const roles: Role[] = ["owner", "manager", "receptionist", "trainer", "member"];

    // renew, freeze, resume
    expect(canExecuteMembershipAction("owner", "renew")).toBe(true);
    expect(canExecuteMembershipAction("manager", "renew")).toBe(true);
    expect(canExecuteMembershipAction("receptionist", "renew")).toBe(true);
    expect(canExecuteMembershipAction("trainer", "renew")).toBe(false);

    expect(canExecuteMembershipAction("receptionist", "freeze")).toBe(true);
    expect(canExecuteMembershipAction("receptionist", "resume")).toBe(true);

    // extend, upgrade, end are owner & manager only
    expect(canExecuteMembershipAction("owner", "extend")).toBe(true);
    expect(canExecuteMembershipAction("manager", "extend")).toBe(true);
    expect(canExecuteMembershipAction("receptionist", "extend")).toBe(false);

    expect(canExecuteMembershipAction("receptionist", "upgrade")).toBe(false);
    expect(canExecuteMembershipAction("receptionist", "end")).toBe(false);
  });

  it("requireAuth validates authentication and authorization correctly", async () => {
    const getSession = authModule.getSession as unknown as ReturnType<typeof vi.fn>;

    // 1. Unauthenticated -> 401
    getSession.mockResolvedValueOnce(null);
    const unauth = await requireAuth();
    expect("response" in unauth).toBe(true);
    if ("response" in unauth) {
      expect(unauth.response.status).toBe(401);
    }

    // 2. Forbidden role -> 403
    getSession.mockResolvedValueOnce({
      userId: "u1",
      gymId: "g1",
      role: "receptionist",
    });
    const forbidden = await requireAuth(["owner", "manager"]);
    expect("response" in forbidden).toBe(true);
    if ("response" in forbidden) {
      expect(forbidden.response.status).toBe(403);
    }

    // 3. Authorized -> 200 / auth object
    getSession.mockResolvedValueOnce({
      userId: "u1",
      gymId: "g1",
      branchId: "b1",
      role: "owner",
    });
    const authorized = await requireAuth(["owner"]);
    expect("auth" in authorized).toBe(true);
    if ("auth" in authorized) {
      expect(authorized.auth.gymId).toBe("g1");
      expect(authorized.auth.role).toBe("owner");
    }
  });
});

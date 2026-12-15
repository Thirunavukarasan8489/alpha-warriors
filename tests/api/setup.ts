import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { vi } from "vitest";
import { signSession } from "@/lib/auth";
import { User, Gym, Branch } from "@/models";
import type { IGym } from "@/models/Gym";
import type { IBranch } from "@/models/Branch";
import type { IUser } from "@/models/User";

// Load .env.test explicitly
const envTestPath = path.resolve(process.cwd(), ".env.test");
if (fs.existsSync(envTestPath)) {
  const envContent = fs.readFileSync(envTestPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [key, ...values] = trimmed.split("=");
    if (key && values.length > 0) {
      process.env[key.trim()] = values.join("=").trim();
    }
  }
}

export const activeCookies = new Map<string, { value: string }>();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => activeCookies.get(name),
    set: (name: string, value: string) => {
      activeCookies.set(name, { value });
    },
    delete: (name: string) => {
      activeCookies.delete(name);
    },
  })),
}));

export interface TestContext {
  gymA: IGym;
  gymB: IGym;
  branchMain: IBranch;
  branchSecond: IBranch;
  users: {
    owner: IUser;
    manager: IUser;
    manager2: IUser;
    receptionist: IUser;
    trainer1: IUser;
    trainer2: IUser;
    deactivated: IUser;
    gymBOwner: IUser;
  };
  tokens: {
    owner: string;
    manager: string;
    manager2: string;
    receptionist: string;
    trainer1: string;
    trainer2: string;
    deactivated: string;
    gymBOwner: string;
  };
}

let contextCache: TestContext | null = null;

export async function setupApiTest(): Promise<TestContext> {
  if (contextCache) return contextCache;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  const gymA = await Gym.findOne({ phone: "919000000001" });
  const gymB = await Gym.findOne({ phone: "919100000001" });
  const branchMain = await Branch.findOne({ gymId: gymA!._id, name: "Main" });
  const branchSecond = await Branch.findOne({ gymId: gymA!._id, name: "Second" });

  const owner = await User.findOne({ phone: "919000000001" });
  const manager = await User.findOne({ phone: "919000000002" });
  const manager2 = await User.findOne({ phone: "919000000006" });
  const receptionist = await User.findOne({ phone: "919000000003" });
  const trainer1 = await User.findOne({ phone: "919000000004" });
  const trainer2 = await User.findOne({ phone: "919000000007" });
  const deactivated = await User.findOne({ phone: "919000000005" });
  const gymBOwner = await User.findOne({ phone: "919100000001" });

  if (
    !gymA ||
    !gymB ||
    !branchMain ||
    !branchSecond ||
    !owner ||
    !manager ||
    !manager2 ||
    !receptionist ||
    !trainer1 ||
    !trainer2 ||
    !deactivated ||
    !gymBOwner
  ) {
    throw new Error("Test database seed missing required accounts or branches. Run npm run seed:test first.");
  }

  const tokens = {
    owner: await signSession({
      userId: owner!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain?._id.toString(),
      role: "owner",
      name: owner!.name,
      phone: owner!.phone,
    }),
    manager: await signSession({
      userId: manager!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "manager",
      name: manager!.name,
      phone: manager!.phone,
    }),
    manager2: await signSession({
      userId: manager2!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "manager",
      name: manager2!.name,
      phone: manager2!.phone,
    }),
    receptionist: await signSession({
      userId: receptionist!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "receptionist",
      name: receptionist!.name,
      phone: receptionist!.phone,
    }),
    trainer1: await signSession({
      userId: trainer1!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "trainer",
      name: trainer1!.name,
      phone: trainer1!.phone,
    }),
    trainer2: await signSession({
      userId: trainer2!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "trainer",
      name: trainer2!.name,
      phone: trainer2!.phone,
    }),
    deactivated: await signSession({
      userId: deactivated!._id.toString(),
      gymId: gymA!._id.toString(),
      branchId: branchMain!._id.toString(),
      role: "receptionist",
      name: deactivated!.name,
      phone: deactivated!.phone,
    }),
    gymBOwner: await signSession({
      userId: gymBOwner!._id.toString(),
      gymId: gymB!._id.toString(),
      branchId: undefined,
      role: "owner",
      name: gymBOwner!.name,
      phone: gymBOwner!.phone,
    }),
  };

  contextCache = {
    gymA,
    gymB,
    branchMain,
    branchSecond,
    users: {
      owner,
      manager,
      manager2,
      receptionist,
      trainer1,
      trainer2,
      deactivated,
      gymBOwner,
    },
    tokens,
  };

  return contextCache;
}

export function setTestUser(
  tokenOrRole: keyof TestContext["tokens"] | "anonymous" | "tampered",
  ctx: TestContext
) {
  if (tokenOrRole === "anonymous") {
    activeCookies.delete("auth_session");
  } else if (tokenOrRole === "tampered") {
    activeCookies.set("auth_session", { value: "invalid.tampered.jwt.signature" });
  } else {
    activeCookies.set("auth_session", { value: ctx.tokens[tokenOrRole] });
  }
}

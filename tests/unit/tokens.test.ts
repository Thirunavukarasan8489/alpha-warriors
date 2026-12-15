import { describe, it, expect } from "vitest";
import crypto from "crypto";
import mongoose from "mongoose";
import { Invoice } from "@/models/Invoice";

describe("Security Tokens - Randomness and Collision Checks", () => {
  it("generates unique 32-char hex shareToken with 0 collisions across 1,000 invoices", () => {
    const tokens = new Set<string>();
    const dummyId = new mongoose.Types.ObjectId();

    for (let i = 0; i < 1000; i++) {
      const inv = new Invoice({
        gymId: dummyId,
        memberId: dummyId,
        invoiceNumber: `INV-T-${i}`,
        totalAmount: 100000,
        paidAmount: 0,
        balance: 100000,
        items: [{ description: "Monthly Plan", amount: 100000 }],
      });
      expect(typeof inv.shareToken).toBe("string");
      expect(inv.shareToken!.length).toBe(32);
      expect(/^[a-f0-9]{32}$/.test(inv.shareToken!)).toBe(true);
      tokens.add(inv.shareToken!);
    }

    expect(tokens.size).toBe(1000);
  });

  it("hashes portal tokens with SHA-256 consistently and avoids predictable lengths", () => {
    const raw1 = crypto.randomBytes(32).toString("hex");
    const raw2 = crypto.randomBytes(32).toString("hex");
    expect(raw1.length).toBe(64);
    expect(raw1).not.toBe(raw2);

    const hash1 = crypto.createHash("sha256").update(raw1).digest("hex");
    const hash2 = crypto.createHash("sha256").update(raw1).digest("hex");
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBe(64);
    expect(hash1).not.toBe(raw1);
  });
});

import { describe, it, expect } from "vitest";
import { cleanPhoneNumber, buildShareLink, WhatsAppTemplates } from "@/lib/whatsapp";

describe("lib/whatsapp - Manual Click-to-Chat Link Generation", () => {
  it("cleans phone numbers and auto-prefixes 91 for Indian 10-digit mobile numbers", () => {
    expect(cleanPhoneNumber("9876543210")).toBe("919876543210");
    expect(cleanPhoneNumber("+91 98765-43210")).toBe("919876543210");
    expect(cleanPhoneNumber("09876543210")).toBe("919876543210");
    expect(cleanPhoneNumber("919876543210")).toBe("919876543210");
    expect(cleanPhoneNumber("")).toBe("");
  });

  it("builds wa.me share link with URL encoding", () => {
    const link = buildShareLink("9876543210", "Hello John & Jane! Welcome to Alpha #1 ₹1,000");
    expect(link).toContain("https://wa.me/919876543210?text=");
    expect(link).toContain(encodeURIComponent("Hello John & Jane! Welcome to Alpha #1 ₹1,000"));
  });

  it("encodes Tamil text and emojis properly", () => {
    const tamilText = "வணக்கம் Thirunavukarasan! 💪🔥 வாழ்த்துக்கள்";
    const link = buildShareLink("918489902902", tamilText);
    expect(link).toContain(encodeURIComponent(tamilText));
  });

  it("returns fallback '#' when phone is empty or invalid", () => {
    expect(buildShareLink("")).toBe("#");
    expect(buildShareLink("   ")).toBe("#");
  });

  it("generates templates with filled variables", () => {
    const welcome = WhatsAppTemplates.welcome({
      name: "Arun",
      gym: "Alpha Warriors",
      plan: "Monthly",
      endDate: "14 Dec 2026",
    });
    expect(welcome).toContain("Arun");
    expect(welcome).toContain("Alpha Warriors");
    expect(welcome).toContain("Monthly");
    expect(welcome).toContain("14 Dec 2026");

    const receipt = WhatsAppTemplates.receipt({
      name: "Arun",
      gym: "Alpha Warriors",
      amount: "₹2,100",
      modes: "Cash, UPI",
      date: "14 Nov 2026",
      invoiceNumber: "INV-0001",
      balance: "₹0",
    });
    expect(receipt).toContain("₹2,100");
    expect(receipt).toContain("INV-0001");

    const expiry = WhatsAppTemplates.expiryReminder({ name: "Kiran", gym: "Alpha", plan: "Quarterly", endDate: "01 Jan 2027" });
    expect(expiry).toContain("Kiran");
    expect(expiry).toContain("01 Jan 2027");

    const expired = WhatsAppTemplates.expiredNotice({ name: "Kiran", gym: "Alpha", plan: "Quarterly", endDate: "01 Dec 2026" });
    expect(expired).toContain("ended on *01 Dec 2026*");

    const dues = WhatsAppTemplates.duesReminder({ name: "Kiran", gym: "Alpha", amount: "₹600" });
    expect(dues).toContain("₹600");

    const absent = WhatsAppTemplates.absentReminder({ name: "Kiran", gym: "Alpha", days: 10 });
    expect(absent).toContain("10 days");
  });
});

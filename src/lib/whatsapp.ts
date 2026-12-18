import { sanitizePhone } from "./validation";
import { formatDate } from "./dates";
import { formatPaise } from "./money";

/**
 * WhatsApp sharing helpers.
 * Note: Never sends messages automatically. It builds `wa.me` links so a user presses send.
 */

/**
 * Format phone number to clean country code digits (e.g. 919876543210)
 */
export function cleanPhoneNumber(phone: string): string {
  if (!phone) return "";
  return sanitizePhone(phone);
}

/**
 * Build a wa.me direct share link.
 */
export function buildShareLink(phone: string, message: string = ""): string {
  const digits = cleanPhoneNumber(phone);
  if (!digits) return "#";
  if (!message) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message.trim())}`;
}

export interface TemplateParams {
  name?: string;
  gym?: string;
  plan?: string;
  endDate?: string;
  amount?: string;
  modes?: string;
  date?: string;
  invoiceNumber?: string;
  balance?: string;
  days?: number | string;
}

const ENV_PUBLIC_URL = process.env.NEXT_PUBLIC_APP_URL?.trim();
const PUBLIC_APP_URL = (
  ENV_PUBLIC_URL && /^https:\/\//i.test(ENV_PUBLIC_URL)
    ? ENV_PUBLIC_URL
    : "https://alpha-warriors-phi.vercel.app"
).replace(/\/$/, "");

/**
 * Public brand URL used to trigger WhatsApp's OpenGraph logo preview card.
 */
export function getPublicBrandLink(gym?: string): string {
  const brandName = (gym || "Alpha Warriors Fitness").trim().toLowerCase();
  if (brandName.includes("alpha warriors")) {
    return `${PUBLIC_APP_URL}/gym`;
  }
  return "";
}

/**
 * Branded header placed at the top of WhatsApp messages.
 */
export function buildBrandedWhatsAppHeader(gym?: string): string {
  const brandName = (gym || "Alpha Warriors Fitness").trim();
  return brandName.toLowerCase().includes("alpha warriors")
    ? `*🏋️ ${brandName}*\n_TRAIN • PUSH • DOMINATE_\n──────────────`
    : `*🏋️ ${brandName}*\n──────────────`;
}

/**
 * Append the public brand URL so WhatsApp displays the og:image logo preview card.
 */
export function withBrandPreviewLink(message: string, gym?: string): string {
  const trimmed = message.trim();
  if (!trimmed) return "";
  const brandLink = getPublicBrandLink(gym);
  if (!brandLink || /https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}\n\n${brandLink}`;
}

/**
 * Ensure a WhatsApp message starts with a branded header without duplicating it,
 * and carries a public link for WhatsApp's OpenGraph logo preview card when applicable.
 */
export function withBrandedHeader(message: string, gym?: string): string {
  const trimmed = message.trim();
  if (!trimmed) return "";
  const withHeader =
    trimmed.startsWith("*🏋️") || trimmed.toUpperCase().startsWith("*ALPHA WARRIORS")
      ? trimmed
      : `${buildBrandedWhatsAppHeader(gym)}\n\n${trimmed}`;
  return withBrandPreviewLink(withHeader, gym);
}

/**
 * Generate formatted WhatsApp message templates
 */
export const WhatsAppTemplates = {
  welcome: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\nHello ${p.name || "Member"}, welcome to *${p.gym || "our Gym"}*! 🎉\nYour membership for *${p.plan || "Plan"}* is active until *${p.endDate || ""}*. Stay consistent, stay strong! 💪`,
      p.gym
    ),

  receipt: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\n*Payment Receipt*\n\nHi ${p.name || "Member"},\nWe received *${p.amount}* via ${p.modes || "Cash/UPI"} on ${p.date}.\nReceipt / Invoice: ${p.invoiceNumber || "N/A"}\nRemaining Balance: *${p.balance || "₹0"}*\n\nThank you for training with us! 🏋️‍♂️`,
      p.gym
    ),

  expiryReminder: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\nHi ${p.name || "Member"},\nYour membership at *${p.gym || "our Gym"}* (${p.plan || ""}) is ending on *${p.endDate}*.\nRenew today to keep your fitness streak uninterrupted! ⚡`,
      p.gym
    ),

  expiredNotice: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\nHi ${p.name || "Member"},\nYour membership at *${p.gym || "our Gym"}* (${p.plan || ""}) ended on *${p.endDate}*.\nWe miss having you on the floor — renew today to get back into training! 💪`,
      p.gym
    ),

  duesReminder: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\nHi ${p.name || "Member"},\nFriendly reminder from *${p.gym || "our Gym"}*: an amount of *${p.amount}* is pending towards your membership.\nPlease clear it at your earliest convenience. Thank you! 🙏`,
      p.gym
    ),

  absentReminder: (p: TemplateParams) =>
    withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(p.gym)}\n\nHey ${p.name || "Member"}, we noticed you haven't checked in for the last ${p.days || 7} days at *${p.gym || "our Gym"}*! We miss seeing you crush your workouts. Come back soon! 🔥`,
      p.gym
    ),
};

export interface GymWhatsAppTemplates {
  expiringSoon?: string;
  expired?: string;
  dues?: string;
  absent?: string;
}

export type WhatsAppMessageType =
  | "welcome"
  | "receipt"
  | "reminder_expiry"
  | "reminder_expiring"
  | "reminder_expired"
  | "reminder_dues"
  | "reminder_absent"
  | "custom";

/**
 * Render a gym-configured template string with placeholder substitution.
 * Falls back to the built-in template string whenever the custom template is empty.
 */
export function renderWhatsAppTemplate(
  template: string | undefined,
  fallback: string,
  params: TemplateParams
): string {
  const source = template && template.trim() ? template : fallback;
  const replacements: Record<string, string> = {
    "{name}": params.name || "Member",
    "{gym}": params.gym || "our Gym",
    "{plan}": params.plan || "Membership",
    "{endDate}": params.endDate || "",
    "{amount}": params.amount || "₹0",
    "{modes}": params.modes || "Cash/UPI",
    "{date}": params.date || "",
    "{invoiceNumber}": params.invoiceNumber || "N/A",
    "{balance}": params.balance || "₹0",
    "{days}": String(params.days ?? 7),
  };

  const rendered = Object.entries(replacements).reduce(
    (text, [token, value]) => text.split(token).join(value),
    source
  );
  return withBrandedHeader(rendered, params.gym);
}

/**
 * Build a contextual WhatsApp message and message log type for a member card/profile.
 */
export function buildMemberWhatsAppPayload(input: {
  name: string;
  displayStatus?: string;
  gymName?: string;
  currentPlan?: string | null;
  endDate?: Date | string | null;
  dues?: number;
  templates?: GymWhatsAppTemplates;
}): { message: string; type: WhatsAppMessageType } {
  const gym = input.gymName?.trim() || "Alpha Warriors Fitness";
  const name = input.name?.trim() || "Member";
  const plan = input.currentPlan || "Membership";
  const endDate = input.endDate ? formatDate(input.endDate) : "";

  if (input.displayStatus === "expiring") {
    return {
      type: "reminder_expiring",
      message: renderWhatsAppTemplate(
        input.templates?.expiringSoon,
        WhatsAppTemplates.expiryReminder({ gym, name, plan, endDate }),
        { gym, name, plan, endDate }
      ),
    };
  }

  if (input.displayStatus === "expired") {
    return {
      type: "reminder_expired",
      message: renderWhatsAppTemplate(
        input.templates?.expired,
        WhatsAppTemplates.expiredNotice({ gym, name, plan, endDate }),
        { gym, name, plan, endDate }
      ),
    };
  }

  if ((input.dues || 0) > 0) {
    const amount = formatPaise(input.dues || 0);
    return {
      type: "reminder_dues",
      message: renderWhatsAppTemplate(
        input.templates?.dues,
        WhatsAppTemplates.duesReminder({ gym, name, amount }),
        { gym, name, amount }
      ),
    };
  }

  if (input.currentPlan && endDate && endDate !== "—") {
    return {
      type: "welcome",
      message: WhatsAppTemplates.welcome({ gym, name, plan: input.currentPlan, endDate }),
    };
  }

  return {
    type: "custom",
    message: withBrandPreviewLink(
      `${buildBrandedWhatsAppHeader(gym)}\n\nHi ${name}, greetings from *${gym}*! How is your training going? Let us know if you need any assistance with your membership or workouts. 💪`,
      gym
    ),
  };
}


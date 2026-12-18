import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/rbac";
import { Gym } from "@/models";

export async function GET(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager"]);
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    await connectDB();
    const gym = await Gym.findById(auth.gymId);

    return NextResponse.json({
      data: gym?.settings?.templates || {
        expiringSoon:
          "*🏋️ {gym}*\n──────────────\nHi {name}, your {plan} membership at {gym} is expiring on {endDate}. Renew today to continue your fitness streak!",
        expired:
          "*🏋️ {gym}*\n──────────────\nHi {name}, your {plan} membership at {gym} ended on {endDate}. We miss having you on the floor — renew today!",
        dues:
          "*🏋️ {gym}*\n──────────────\nHi {name}, friendly reminder that a balance of {amount} is pending for your membership at {gym}. Please clear it at the front desk.",
        absent:
          "*🏋️ {gym}*\n──────────────\nHey {name}, we noticed you haven't visited {gym} in {days} days! Don't let your warrior streak break — see you at the gym tomorrow!",
      },
    });
  } catch (error) {
    console.error("Fetch templates error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to load templates" } },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager"]);
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    const body = await req.json();
    const { expiringSoon, expired, dues, absent } = body;

    await connectDB();
    let gym = await Gym.findById(auth.gymId);
    if (!gym) {
      gym = await Gym.create({
        _id: auth.gymId,
        name: "Alpha Warriors Fitness",
        phone: "918489902902",
        settings: {
          defaultTaxPercent: 18,
          expiringSoonDays: 7,
          memberCodePrefix: "AW-",
          nextMemberCodeNumber: 1001,
          invoicePrefix: "INV-",
          nextInvoiceNumber: 1,
        },
      });
    }

    if (!gym.settings.templates) {
      gym.settings.templates = {};
    }

    if (expiringSoon !== undefined) gym.settings.templates.expiringSoon = expiringSoon;
    if (expired !== undefined) gym.settings.templates.expired = expired;
    if (dues !== undefined) gym.settings.templates.dues = dues;
    if (absent !== undefined) gym.settings.templates.absent = absent;

    gym.markModified("settings");
    await gym.save();

    return NextResponse.json({ data: gym.settings.templates });
  } catch (error) {
    console.error("Update templates error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to save templates" } },
      { status: 500 }
    );
  }
}

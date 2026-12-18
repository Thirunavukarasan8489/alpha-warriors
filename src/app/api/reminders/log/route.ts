import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/rbac";
import { Message, MESSAGE_TYPES } from "@/models";

const logReminderSchema = z.object({
  memberId: z.string().min(1, "memberId is required"),
  type: z.enum(MESSAGE_TYPES),
});

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist"]);
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    const body = await req.json();
    const parsed = logReminderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: parsed.error.issues[0]?.message || "memberId and valid type are required",
          },
        },
        { status: 422 }
      );
    }

    const { memberId, type } = parsed.data;
    await connectDB();

    await Message.create({
      gymId: auth.gymId,
      branchId: auth.branchId,
      memberId,
      type,
      sharedAt: new Date(),
      sharedBy: auth.userId,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Log reminder share error:", error);
    // As per AGENTS.md, logging failures must never break the user experience
    return NextResponse.json({ success: false });
  }
}

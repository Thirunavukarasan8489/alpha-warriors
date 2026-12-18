import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/rbac";
import { Message, MESSAGE_TYPES } from "@/models";

const logMessageSchema = z.object({
  memberId: z.string().min(1, "memberId is required"),
  type: z.enum(MESSAGE_TYPES),
});

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist"]);
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    const body = await req.json();
    const parsed = logMessageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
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
      memberId,
      type,
      channel: "whatsapp",
      sharedAt: new Date(),
      sharedBy: auth.userId,
    });

    return NextResponse.json({ data: { success: true } });
  } catch (error) {
    console.error("Log message error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to log message" } },
      { status: 500 }
    );
  }
}


import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/rbac";
import { Attendance, Member } from "@/models";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    const { id } = await params;
    await connectDB();

    const member = await Member.findOne({ _id: id, gymId: auth.gymId, isDeleted: false }).select("trainerId").lean();
    if (!member) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Member not found" } },
        { status: 404 }
      );
    }

    if (auth.role === "trainer" && member.trainerId && member.trainerId.toString() !== auth.userId) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "You do not have access to this member" } },
        { status: 403 }
      );
    }

    const attendanceRecords = await Attendance.find({
      gymId: auth.gymId,
      memberId: id,
    })
      .sort({ checkInAt: -1 })
      .limit(60);

    return NextResponse.json({
      data: attendanceRecords.map((a) => ({
        id: a._id,
        checkInAt: a.checkInAt,
        source: a.source,
      })),
    });
  } catch (error) {
    console.error("Fetch member attendance error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to fetch attendance" } },
      { status: 500 }
    );
  }
}


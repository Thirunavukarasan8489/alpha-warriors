import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth, canManagePlans } from "@/lib/rbac";
import { Plan } from "@/models";
import { planSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const authResult = await requireAuth();
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    await connectDB();

    const searchParams = req.nextUrl.searchParams;
    const includeInactive = searchParams.get("includeInactive") === "true";

    const filter: Record<string, unknown> = {
      gymId: auth.gymId,
      name: { $not: /^admission$/i },
    };
    if (!includeInactive) {
      filter.isActive = true;
    }

    const plans = await Plan.find(filter).sort({ durationDays: 1, price: 1 });

    return NextResponse.json({
      data: plans.map((p) => {
        const isOneMonth = p.durationDays === 30 || p.name.toLowerCase().includes("month");
        return {
          id: p._id,
          name: p.name,
          durationDays: p.durationDays,
          price: p.price,
          admissionFee: isOneMonth ? (p.admissionFee || 0) : 0,
          taxPercent: p.taxPercent,
          sessions: p.sessions,
          isActive: p.isActive,
        };
      }),
    });
  } catch (error) {
    console.error("Fetch plans error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to fetch plans" } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authResult = await requireAuth();
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  if (!canManagePlans(auth.role)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only owner and manager can create plans" } },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = planSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message || "Invalid plan details",
            details: parsed.error.issues,
          },
        },
        { status: 422 }
      );
    }

    // Prevent creating a separate plan called "Admission"
    if (/^admission$/i.test(parsed.data.name.trim())) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              "Admission is not a separate plan. To set the admission fee, choose the 1 Month / Monthly plan and enter the admission fee.",
          },
        },
        { status: 422 }
      );
    }

    await connectDB();

    const isOneMonth =
      parsed.data.durationDays === 30 ||
      parsed.data.name.toLowerCase().includes("month");

    const plan = await Plan.create({
      gymId: auth.gymId,
      ...parsed.data,
      // Admission fee is ONLY for the 1 Month plan
      admissionFee: isOneMonth ? (parsed.data.admissionFee || 0) : 0,
    });

    return NextResponse.json(
      {
        data: {
          id: plan._id,
          name: plan.name,
          durationDays: plan.durationDays,
          price: plan.price,
          admissionFee: plan.admissionFee || 0,
          taxPercent: plan.taxPercent,
          sessions: plan.sessions,
          isActive: plan.isActive,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create plan error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to create plan" } },
      { status: 500 }
    );
  }
}


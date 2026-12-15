import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { PayrollRun, User, Expense, AuditLog } from "@/models";
import { requireAuth } from "@/lib/rbac";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth(["owner"]);
  if ("response" in authResult) return authResult.response;
  const { gymId, userId } = authResult.auth;
  const { id } = await params;

  try {
    await connectDB();
    const run = await PayrollRun.findOne({ _id: id, gymId });
    if (!run) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Payroll record not found" } },
        { status: 404 }
      );
    }

    if (run.status === "paid") {
      return NextResponse.json(
        { error: { code: "CONFLICT", message: "This payroll entry has already been paid" } },
        { status: 409 }
      );
    }

    const staff = await User.findOne({ _id: run.staffId, gymId }).lean();
    if (!staff) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Staff user not found" } },
        { status: 404 }
      );
    }

    // Compensating rollback tracking for payroll disbursement (B-015)
    let createdExpenseId: unknown = null;
    let payrollMarkedPaid = false;

    const rollbackPay = async () => {
      if (payrollMarkedPaid) {
        await PayrollRun.findByIdAndUpdate(id, {
          $set: { status: "draft" },
          $unset: { paidAt: "", paidBy: "", expenseId: "" },
        }).catch(() => {});
      }
      if (createdExpenseId) {
        await Expense.deleteOne({ _id: createdExpenseId }).catch(() => {});
      }
    };

    try {
      // 1. Create an Expense row in the "salary" category (feeds 14-expenses)
      const expense = await Expense.create({
        gymId,
        branchId: staff.branchIds?.[0] || undefined,
        category: "salary",
        amount: run.netPay,
        date: new Date(),
        payrollRunId: run._id,
        note: `Staff Salary: ${staff.name} (${run.month}). Base: ₹${run.baseSalary / 100}, Commission: ₹${run.commission / 100}, Deductions: ₹${run.deductions / 100}`,
        createdBy: userId,
        isDeleted: false,
      });
      createdExpenseId = expense._id;

      // 2. Atomic conditional lock and update of the PayrollRun
      const lockedRun = await PayrollRun.findOneAndUpdate(
        { _id: id, gymId, status: "draft" },
        {
          $set: {
            status: "paid",
            paidAt: new Date(),
            paidBy: userId,
            expenseId: expense._id,
          },
        },
        { new: true }
      );
      if (!lockedRun) {
        await rollbackPay();
        return NextResponse.json(
          { error: { code: "CONFLICT", message: "This payroll entry has already been paid" } },
          { status: 409 }
        );
      }
      payrollMarkedPaid = true;

      await AuditLog.create({
        gymId,
        userId,
        action: "PAYROLL_PAID",
        resource: "PayrollRun",
        resourceId: id,
        details: {
          staffName: staff.name,
          month: run.month,
          netPay: run.netPay,
          expenseId: expense._id.toString(),
        },
      });

      return NextResponse.json({
        data: {
          id: lockedRun._id.toString(),
          status: lockedRun.status,
          paidAt: lockedRun.paidAt,
          netPay: lockedRun.netPay,
          expenseId: expense._id.toString(),
        },
      });
    } catch (txErr) {
      await rollbackPay();
      throw txErr;
    }
  } catch (error: unknown) {
    console.error("POST /api/payroll/[id]/pay error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to process payroll payment" } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth, canVoidPayments } from "@/lib/rbac";
import { Payment, Invoice, AuditLog } from "@/models";
import { voidPaymentSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;
  if (!canVoidPayments(auth.role)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only owner and manager can void payments" } },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = voidPaymentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message || "Reason is required to void payment",
          },
        },
        { status: 422 }
      );
    }

    await connectDB();

    // 1. Atomic mark-as-void (prevents concurrent double-void)
    const payment = await Payment.findOneAndUpdate(
      { _id: id, gymId: auth.gymId, isVoid: false },
      {
        $set: {
          isVoid: true,
          voidReason: parsed.data.reason,
          voidAt: new Date(),
          voidBy: auth.userId as unknown as import("mongoose").Types.ObjectId,
        },
      },
      { new: true }
    );

    if (!payment) {
      const existing = await Payment.findOne({ _id: id, gymId: auth.gymId }).select("isVoid").lean();
      if (!existing) {
        return NextResponse.json(
          { error: { code: "NOT_FOUND", message: "Payment not found" } },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "This payment has already been voided" } },
        { status: 400 }
      );
    }

    // 2. Atomically restore invoice balance
    let invoice = null;
    if (payment.invoiceId) {
      invoice = await Invoice.findOneAndUpdate(
        { _id: payment.invoiceId, gymId: auth.gymId },
        { $inc: { paidAmount: -payment.amount, balance: payment.amount } },
        { new: true }
      );
      if (invoice) {
        invoice.paidAmount = Math.max(0, invoice.paidAmount);
        invoice.balance = Math.max(0, invoice.totalAmount - invoice.paidAmount);
        invoice.status = invoice.paidAmount === 0 ? "unpaid" : invoice.balance === 0 ? "paid" : "partial";
        await invoice.save();
      }
    }

    // 3. Write audit log
    await AuditLog.create({
      gymId: auth.gymId,
      userId: auth.userId,
      action: "VOID_PAYMENT",
      targetType: "payment",
      targetId: id,
      reason: parsed.data.reason,
      metadata: {
        paymentNumber: payment.paymentNumber,
        amount: payment.amount,
        invoiceId: payment.invoiceId,
        newInvoiceBalance: invoice?.balance,
      },
    });

    return NextResponse.json({
      data: {
        id: payment._id,
        isVoid: true,
        restoredInvoiceBalance: invoice?.balance,
      },
    });
  } catch (error) {
    console.error("Void payment error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to void payment" } },
      { status: 500 }
    );
  }
}


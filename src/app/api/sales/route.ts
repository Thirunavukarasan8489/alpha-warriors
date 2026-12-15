import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Sale, Product, Payment, Member, AuditLog } from "@/models";
import { requireAuth } from "@/lib/rbac";
import { sanitizePhone } from "@/lib/validation";
import { resolveBranchScope } from "@/lib/scope";
import { generatePaymentNumber } from "@/lib/money";
import { z } from "zod";

const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1, "At least one product must be selected"),
  memberId: z.string().optional(),
  guestName: z.string().optional(),
  guestPhone: z.string().optional(),
  discountPaise: z.number().int().min(0).default(0),
  paymentModes: z
    .array(
      z.object({
        mode: z.enum(["cash", "upi", "card", "bank_transfer"]),
        amount: z.number().int().min(0),
      })
    )
    .min(1, "Payment mode is required"),
  branchId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist"]);
  if ("response" in authResult) return authResult.response;
  const { gymId, role } = authResult.auth;

  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const branchId = await resolveBranchScope(authResult.auth, searchParams);
    const search = searchParams.get("search")?.trim();

    const query: Record<string, unknown> = { gymId };
    if (branchId) query.branchId = branchId;
    if (search) {
      const regex = new RegExp(search, "i");
      query.$or = [{ saleNumber: regex }, { guestName: regex }, { guestPhone: regex }];
    }

    const sales = await Sale.find(query)
      .populate("memberId", "name phone memberCode")
      .populate("soldBy", "name")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const canSeeCost = role === "owner" || role === "manager";

    interface PopulatedSale {
      _id: { toString(): string };
      saleNumber: string;
      memberId?: { _id: { toString(): string }; name: string; phone: string; memberCode: string } | null;
      guestName?: string;
      guestPhone?: string;
      items: {
        productId?: { toString(): string };
        name: string;
        quantity: number;
        unitPrice: number;
        unitCost: number;
        total: number;
      }[];
      subtotal: number;
      discount: number;
      total: number;
      totalCost: number;
      isVoid: boolean;
      voidReason?: string;
      voidedAt?: Date;
      soldBy?: { name?: string } | null;
      createdAt: Date;
    }

    const formatted = (sales as unknown as PopulatedSale[]).map((s) => ({
      id: s._id.toString(),
      saleNumber: s.saleNumber,
      customer: s.memberId
        ? {
            id: s.memberId._id.toString(),
            name: s.memberId.name,
            phone: s.memberId.phone,
            code: s.memberId.memberCode,
            isMember: true,
          }
        : {
            name: s.guestName || "Walk-in Guest",
            phone: s.guestPhone || "",
            isMember: false,
          },
      items: s.items.map((it) => ({
        productId: it.productId?.toString(),
        name: it.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        unitCost: canSeeCost ? it.unitCost : undefined,
        total: it.total,
      })),
      subtotal: s.subtotal,
      discount: s.discount,
      total: s.total,
      profit: canSeeCost ? s.total - s.totalCost : undefined,
      isVoid: s.isVoid,
      voidReason: s.voidReason,
      voidedAt: s.voidedAt,
      soldBy: s.soldBy?.name || "Staff",
      createdAt: s.createdAt,
    }));

    return NextResponse.json({ data: formatted });
  } catch (error: unknown) {
    console.error("GET /api/sales error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to fetch sales" } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist"]);
  if ("response" in authResult) return authResult.response;
  const { gymId, userId } = authResult.auth;

  try {
    const body = await req.json();
    const parsed = createSaleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0].message } },
        { status: 422 }
      );
    }

    await connectDB();

    // 1. Verify all products and stock
    const itemDetails: {
      productId: unknown;
      name: string;
      quantity: number;
      unitPrice: number;
      unitCost: number;
      total: number;
    }[] = [];

    let subtotalPaise = 0;
    let totalCostPaise = 0;

    for (const item of parsed.data.items) {
      const product = await Product.findOne({ _id: item.productId, gymId, isActive: true });
      if (!product) {
        return NextResponse.json(
          { error: { code: "NOT_FOUND", message: `Product not found or inactive` } },
          { status: 404 }
        );
      }

      if (product.stock < item.quantity) {
        return NextResponse.json(
          {
            error: {
              code: "OUT_OF_STOCK",
              message: `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${item.quantity}`,
            },
          },
          { status: 400 }
        );
      }

      const lineTotal = product.price * item.quantity;
      const lineCost = product.cost * item.quantity;
      subtotalPaise += lineTotal;
      totalCostPaise += lineCost;

      itemDetails.push({
        productId: product._id,
        name: product.name,
        quantity: item.quantity,
        unitPrice: product.price,
        unitCost: product.cost,
        total: lineTotal,
      });
    }

    const discountPaise = Math.min(parsed.data.discountPaise, subtotalPaise);
    const finalTotalPaise = Math.max(0, subtotalPaise - discountPaise);

    // Validate payment modes sum equals total
    const paymentSum = parsed.data.paymentModes.reduce((sum, m) => sum + m.amount, 0);
    if (paymentSum !== finalTotalPaise) {
      return NextResponse.json(
        {
          error: {
            code: "PAYMENT_MISMATCH",
            message: `Total payment modes amount (₹${paymentSum / 100}) does not match sale total (₹${finalTotalPaise / 100})`,
          },
        },
        { status: 400 }
      );
    }

    // 2. Atomic conditional stock deduction & rollback tracking (B-005 & B-015)
    const decrementedProducts: { productId: string; quantity: number }[] = [];
    let createdPaymentId: mongoose.Types.ObjectId | null = null;
    let createdSaleId: mongoose.Types.ObjectId | null = null;

    const rollbackSale = async () => {
      for (const dec of decrementedProducts) {
        await Product.findByIdAndUpdate(dec.productId, { $inc: { stock: dec.quantity } }).catch(() => {});
      }
      if (createdSaleId) await Sale.deleteOne({ _id: createdSaleId }).catch(() => {});
      if (createdPaymentId) await Payment.deleteOne({ _id: createdPaymentId }).catch(() => {});
    };

    try {
      for (const item of parsed.data.items) {
        const updatedProd = await Product.findOneAndUpdate(
          { _id: item.productId, gymId, isActive: true, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { new: true }
        );
        if (!updatedProd) {
          await rollbackSale();
          return NextResponse.json(
            { error: { code: "OUT_OF_STOCK", message: "Insufficient product stock during checkout" } },
            { status: 400 }
          );
        }
        decrementedProducts.push({ productId: item.productId, quantity: item.quantity });
      }

      // 3. Generate sequential sale number & pre-generate Sale ObjectId for Payment.saleId linkage
      const totalSalesCount = await Sale.countDocuments({ gymId });
      const saleNumber = `SALE-${(totalSalesCount + 1).toString().padStart(4, "0")}`;
      const preGeneratedSaleId = new mongoose.Types.ObjectId();

      const resolvedBranchId = await resolveBranchScope(authResult.auth, parsed.data.branchId);

      // Normalize modes ("bank_transfer" -> "bank") and omit zero-amount splits
      const normalizedModes = parsed.data.paymentModes
        .filter((m) => m.amount > 0)
        .map((m) => ({
          mode: (m.mode === "bank_transfer" ? "bank" : m.mode) as "cash" | "upi" | "card" | "bank" | "other",
          amount: m.amount,
        }));

      // 4. Create Payment row linked via saleId (counts in Monthly Collection & Payments log)
      let paymentIdRef: mongoose.Types.ObjectId | undefined;
      if (finalTotalPaise > 0) {
        const payment = await Payment.create({
          gymId,
          branchId: resolvedBranchId,
          saleId: preGeneratedSaleId,
          memberId: parsed.data.memberId || undefined,
          paymentNumber: generatePaymentNumber(),
          amount: finalTotalPaise,
          modes: normalizedModes,
          receivedAt: new Date(),
          receivedBy: userId,
          notes: `POS Merchandise/Supplement Sale #${saleNumber}`,
          isVoid: false,
        });
        createdPaymentId = payment._id as mongoose.Types.ObjectId;
        paymentIdRef = createdPaymentId;
      }

      // 5. Create Sale document
      const cleanGuestPhone = parsed.data.guestPhone
        ? sanitizePhone(parsed.data.guestPhone)
        : undefined;

      const sale = await Sale.create({
        _id: preGeneratedSaleId,
        gymId,
        branchId: resolvedBranchId,
        saleNumber,
        memberId: parsed.data.memberId || undefined,
        guestName: parsed.data.guestName?.trim() || undefined,
        guestPhone: cleanGuestPhone,
        items: itemDetails,
        subtotal: subtotalPaise,
        discount: discountPaise,
        total: finalTotalPaise,
        totalCost: totalCostPaise,
        paymentId: paymentIdRef,
        soldBy: userId,
        isVoid: false,
      });
      createdSaleId = sale._id as mongoose.Types.ObjectId;

      await AuditLog.create({
        gymId,
        userId,
        action: "SALE_COMPLETED",
        resource: "Sale",
        resourceId: sale._id.toString(),
        details: {
          saleNumber,
          total: finalTotalPaise,
          itemsCount: itemDetails.length,
        },
      });

      return NextResponse.json(
        {
          data: {
            id: sale._id.toString(),
            saleNumber: sale.saleNumber,
            total: sale.total,
            items: sale.items,
            customerName: parsed.data.guestName || "Member",
            createdAt: sale.createdAt,
          },
        },
        { status: 201 }
      );
    } catch (txErr) {
      await rollbackSale();
      throw txErr;
    }
  } catch (error: unknown) {
    console.error("POST /api/sales error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to process sale" } },
      { status: 500 }
    );
  }
}

import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";

// Load .env.test explicitly
const envTestPath = path.resolve(process.cwd(), ".env.test");
if (fs.existsSync(envTestPath)) {
  const envContent = fs.readFileSync(envTestPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [key, ...values] = trimmed.split("=");
    if (key && values.length > 0) {
      process.env[key.trim()] = values.join("=").trim();
    }
  }
}

const MONGODB_URI = process.env.MONGODB_URI;

// GROUND RULE: STRICT SAFEGUARD AGAINST PRODUCTION DATABASE
if (!MONGODB_URI || !MONGODB_URI.includes("alpha_warriors_test")) {
  console.error("FATAL: MONGODB_URI must point to 'alpha_warriors_test'!");
  console.error("Received URI:", MONGODB_URI);
  process.exit(1);
}

// Import models
import { Gym } from "../src/models/Gym";
import { Branch } from "../src/models/Branch";
import { User } from "../src/models/User";
import { Plan } from "../src/models/Plan";
import { Member } from "../src/models/Member";
import { Membership } from "../src/models/Membership";
import { Invoice } from "../src/models/Invoice";
import { Payment } from "../src/models/Payment";
import { Attendance } from "../src/models/Attendance";
import { Product } from "../src/models/Product";
import { Sale } from "../src/models/Sale";
import { Lead } from "../src/models/Lead";
import { Expense } from "../src/models/Expense";
import { PayrollRun } from "../src/models/PayrollRun";
import { WorkoutPlan } from "../src/models/WorkoutPlan";
import { DietPlan } from "../src/models/DietPlan";
import { PARQForm } from "../src/models/PARQForm";
import { AuditLog } from "../src/models/AuditLog";
import { Message } from "../src/models/Message";
import { getStartOfMonth } from "../src/lib/dates";

async function seed() {
  console.log("Connecting to test database:", MONGODB_URI);
  await mongoose.connect(MONGODB_URI!);

  console.log("Wiping test database collections...");
  await Promise.all([
    Gym.deleteMany({}),
    Branch.deleteMany({}),
    User.deleteMany({}),
    Plan.deleteMany({}),
    Member.deleteMany({}),
    Membership.deleteMany({}),
    Invoice.deleteMany({}),
    Payment.deleteMany({}),
    Attendance.deleteMany({}),
    Product.deleteMany({}),
    Sale.deleteMany({}),
    Lead.deleteMany({}),
    Expense.deleteMany({}),
    PayrollRun.deleteMany({}),
    WorkoutPlan.deleteMany({}),
    DietPlan.deleteMany({}),
    PARQForm.deleteMany({}),
    AuditLog.deleteMany({}),
    Message.deleteMany({}),
  ]);

  console.log("Collections wiped clean.");

  const now = new Date();
  const passwordHash = await bcrypt.hash("Test@1234", 10);

  // 1. Seed Gyms
  const gymA = await Gym.create({
    name: "Alpha Warriors Fitness",
    phone: "919000000001",
    email: "contact@alphawarriors.fit",
    address: "123 Warrior Way, Coimbatore, Tamil Nadu",
    gstin: "33AAAAA0000A1Z5",
    state: "Tamil Nadu",
    logo: "https://res.cloudinary.com/mueb7htk/image/upload/v1/alpha-warriors/branding/logo.jpg",
    settings: {
      defaultTaxPercent: 18,
      expiringSoonDays: 7,
      memberCodePrefix: "AW-",
      nextMemberCodeNumber: 1050,
      invoicePrefix: "INV-",
      nextInvoiceNumber: 1050,
      templates: {
        expiringSoon: "Hi {name}, your {plan} membership at {gym} expires on {endDate}.",
        expired: "Hi {name}, your {plan} membership at {gym} expired on {endDate}.",
        dues: "Hi {name}, pending dues of {amount} at {gym}.",
        absent: "Hey {name}, we missed you for {days} days at {gym}!",
      },
    },
  });

  const branchMain = await Branch.create({
    gymId: gymA._id,
    name: "Main",
    address: "123 Warrior Way, Coimbatore",
    phone: "919000000001",
    isDefault: true,
    isActive: true,
  });

  const branchSecond = await Branch.create({
    gymId: gymA._id,
    name: "Second",
    address: "456 Cross Cut Rd, Gandhipuram",
    phone: "919000000099",
    isDefault: false,
    isActive: true,
  });

  // Gym B (Isolation test)
  const gymB = await Gym.create({
    name: "Other Gym",
    phone: "919100000001",
    email: "contact@othergym.fit",
    address: "888 Rival St, Chennai",
    settings: {
      defaultTaxPercent: 18,
      expiringSoonDays: 7,
      memberCodePrefix: "OG-",
      nextMemberCodeNumber: 1005,
      invoicePrefix: "OG-",
      nextInvoiceNumber: 1005,
    },
  });

  const branchGymB = await Branch.create({
    gymId: gymB._id,
    name: "Main Branch",
    address: "888 Rival St, Chennai",
    phone: "919100000001",
    isDefault: true,
    isActive: true,
  });

  // 2. Seed Users
  const userOwnerA = await User.create({
    gymId: gymA._id,
    branchIds: [],
    phone: "919000000001",
    email: "owner@alphawarriors.fit",
    name: "Alpha Owner",
    passwordHash,
    role: "owner",
    isActive: true,
  });

  const userManager1 = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000002",
    email: "manager1@alphawarriors.fit",
    name: "Manager One",
    passwordHash,
    role: "manager",
    isActive: true,
  });

  const userManager2 = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000006",
    email: "manager2@alphawarriors.fit",
    name: "Manager Two (Peer)",
    passwordHash,
    role: "manager",
    isActive: true,
  });

  const userReceptionist = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000003",
    email: "reception@alphawarriors.fit",
    name: "Frontdesk Staff",
    passwordHash,
    role: "receptionist",
    isActive: true,
  });

  const userTrainer1 = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000004",
    email: "coach1@alphawarriors.fit",
    name: "Coach Mike",
    passwordHash,
    role: "trainer",
    isActive: true,
    payroll: {
      baseSalary: 2500000,
      commissionPercent: 10,
    },
  });

  const userTrainer2 = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000007",
    email: "coach2@alphawarriors.fit",
    name: "Coach Sarah",
    passwordHash,
    role: "trainer",
    isActive: true,
  });

  const userDeactivatedReceptionist = await User.create({
    gymId: gymA._id,
    branchIds: [branchMain._id],
    phone: "919000000005",
    email: "deactivated@alphawarriors.fit",
    name: "Inactive Staff",
    passwordHash,
    role: "receptionist",
    isActive: false,
  });

  // Gym B User
  const userOwnerB = await User.create({
    gymId: gymB._id,
    branchIds: [branchGymB._id],
    phone: "919100000001",
    email: "owner@othergym.fit",
    name: "Gym B Owner",
    passwordHash,
    role: "owner",
    isActive: true,
  });

  // 3. Seed Plans (Gym A)
  const plan1Day = await Plan.create({
    gymId: gymA._id,
    name: "1 Day Plan",
    durationDays: 1,
    price: 10000, // ₹100
    taxPercent: 18,
    isActive: true,
  });

  const plan1Week = await Plan.create({
    gymId: gymA._id,
    name: "1 Week Plan",
    durationDays: 7,
    price: 25000, // ₹250
    taxPercent: 18,
    isActive: true,
  });

  const plan1Month = await Plan.create({
    gymId: gymA._id,
    name: "1 Month Plan",
    durationDays: 30,
    price: 100000, // ₹1,000
    admissionFee: 120000, // ₹1,200 admission fee
    taxPercent: 18,
    isActive: true,
  });

  const plan3Months = await Plan.create({
    gymId: gymA._id,
    name: "3 Months Plan",
    durationDays: 90,
    price: 270000, // ₹2,700
    taxPercent: 18,
    sessions: 10,
    isActive: true,
  });

  const plan6Months = await Plan.create({
    gymId: gymA._id,
    name: "6 Months Plan",
    durationDays: 182,
    price: 450000, // ₹4,500
    taxPercent: 18,
    isActive: true,
  });

  const plan1Year = await Plan.create({
    gymId: gymA._id,
    name: "1 Year Plan",
    durationDays: 365,
    price: 900000, // ₹9,000
    taxPercent: 18,
    isActive: true,
  });

  const planOldInactive = await Plan.create({
    gymId: gymA._id,
    name: "Old Plan",
    durationDays: 30,
    price: 50000, // ₹500
    taxPercent: 18,
    isActive: false,
  });

  // Gym B Plan
  const planGymB = await Plan.create({
    gymId: gymB._id,
    name: "Gym B Basic",
    durationDays: 30,
    price: 150000,
    taxPercent: 18,
    isActive: true,
  });

  // Helper date function
  function shiftDays(base: Date, days: number): Date {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  }

  const startOfIstMonth = getStartOfMonth(now);
  const firstOfMonth0005Ist = new Date(startOfIstMonth.getTime() + 5 * 60 * 1000); // 00:05 IST on 1st of month

  // 4. Seed Members, Memberships, Invoices, Payments (Gym A)
  console.log("Seeding members with diverse statuses and edge cases...");
  let memberSeq = 1001;
  let paymentSeq = 1001;

  async function createMemberRecord(opts: {
    name: string;
    phone: string;
    whatsapp?: string;
    branchId?: mongoose.Types.ObjectId;
    trainerId?: mongoose.Types.ObjectId | null;
    status: "active" | "expiring" | "expired" | "frozen" | "ended" | "none";
    daysLeft?: number;
    daysExpired?: number;
    plan?: { _id: mongoose.Types.ObjectId; name: string; durationDays: number; price: number; admissionFee?: number; taxPercent?: number };
    hasAdmissionFee?: boolean;
    duesPaise?: number;
    photo?: string;
    receivedAt?: Date;
    portalRawToken?: string;
  }) {
    const code = `AW-${memberSeq++}`;
    const token = opts.portalRawToken || crypto.randomBytes(24).toString("hex");
    const portalTokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const member = await Member.create({
      gymId: gymA._id,
      branchId: opts.branchId || branchMain._id,
      memberCode: code,
      name: opts.name,
      phone: opts.phone,
      whatsapp: opts.whatsapp,
      trainerId: opts.trainerId === undefined ? null : opts.trainerId,
      photo: opts.photo,
      joinedAt: shiftDays(now, -60),
      portalTokenHash,
      isDeleted: false,
    });

    if (opts.status === "none" || !opts.plan) {
      return member;
    }

    let startDate: Date;
    let endDate: Date;
    let membershipStatus = "active";
    let freezeStartDate: Date | undefined;
    let freezeEndDate: Date | undefined;

    if (opts.status === "active") {
      startDate = shiftDays(now, -10);
      endDate = shiftDays(now, opts.daysLeft ?? 20);
      membershipStatus = "active";
    } else if (opts.status === "expiring") {
      startDate = shiftDays(now, -25);
      endDate = shiftDays(now, opts.daysLeft ?? 4);
      membershipStatus = "active";
    } else if (opts.status === "expired") {
      startDate = shiftDays(now, -40);
      endDate = shiftDays(now, -(opts.daysExpired ?? 5));
      membershipStatus = "expired";
    } else if (opts.status === "frozen") {
      startDate = shiftDays(now, -20);
      endDate = shiftDays(now, 25);
      freezeStartDate = shiftDays(now, -5);
      freezeEndDate = shiftDays(now, 10);
      membershipStatus = "frozen";
    } else if (opts.status === "ended") {
      startDate = shiftDays(now, -30);
      endDate = shiftDays(now, 0);
      membershipStatus = "ended";
    } else {
      startDate = shiftDays(now, -10);
      endDate = shiftDays(now, 20);
    }

    // Invoice & Payment
    const planCost = opts.plan.price;
    const admissionCost = opts.hasAdmissionFee ? (opts.plan.admissionFee || 120000) : 0;
    const totalAmount = planCost + admissionCost;
    const dues = opts.duesPaise || 0;
    const paidAmount = totalAmount - dues;

    const membership = await Membership.create({
      gymId: gymA._id,
      branchId: opts.branchId || branchMain._id,
      memberId: member._id,
      planId: opts.plan._id,
      planName: opts.plan.name,
      durationDays: opts.plan.durationDays,
      price: planCost,
      admissionFee: admissionCost,
      taxPercent: opts.plan.taxPercent || 18,
      discount: 0,
      finalAmount: totalAmount,
      startDate,
      endDate,
      status: membershipStatus,
      frozenAt: opts.status === "frozen" ? freezeStartDate : undefined,
      expectedResumeDate: opts.status === "frozen" ? freezeEndDate : undefined,
    });

    const items = [
      {
        description: `${opts.plan.name} Membership`,
        amount: planCost,
      },
    ];
    if (opts.hasAdmissionFee && admissionCost > 0) {
      items.push({
        description: "One-Time Admission Fee (1 Month Plan)",
        amount: admissionCost,
      });
    }

    const invoice = await Invoice.create({
      gymId: gymA._id,
      branchId: opts.branchId || branchMain._id,
      memberId: member._id,
      invoiceNumber: `INV-${memberSeq}`,
      items,
      totalAmount,
      paidAmount,
      balance: dues,
      status: dues > 0 ? (paidAmount > 0 ? "partial" : "unpaid") : "paid",
      dueDate: shiftDays(now, 7),
      shareToken: crypto.randomBytes(16).toString("hex"),
    });

    if (paidAmount > 0) {
      await Payment.create({
        gymId: gymA._id,
        branchId: opts.branchId || branchMain._id,
        memberId: member._id,
        invoiceId: invoice._id,
        paymentNumber: `PAY-${paymentSeq++}`,
        amount: paidAmount,
        modes: [
          { mode: "cash", amount: Math.floor(paidAmount / 2) },
          { mode: "upi", amount: paidAmount - Math.floor(paidAmount / 2) },
        ],
        receivedBy: userReceptionist._id,
        receivedAt: opts.receivedAt || now,
        isVoid: false,
      });
    }

    return member;
  }

  // 10 Active members (include 1 at 00:05 IST on 1st of month and 1 with admission fee)
  for (let i = 1; i <= 10; i++) {
    await createMemberRecord({
      name: `Active Athlete ${i}`,
      phone: `9190100000${i.toString().padStart(2, "0")}`,
      status: "active",
      daysLeft: 10 + i * 2,
      plan: plan1Month,
      hasAdmissionFee: i === 1, // 1 member with admission fee
      receivedAt: i === 2 ? firstOfMonth0005Ist : now,
    });
  }

  // 5 Expiring members (within 7 days)
  for (let i = 1; i <= 5; i++) {
    await createMemberRecord({
      name: `Expiring Member ${i}`,
      phone: `9190200000${i.toString().padStart(2, "0")}`,
      status: "expiring",
      daysLeft: i, // 1 to 5 days left
      plan: plan1Month,
    });
  }

  // 5 Expired members
  for (let i = 1; i <= 5; i++) {
    await createMemberRecord({
      name: `Expired Member ${i}`,
      phone: `9190300000${i.toString().padStart(2, "0")}`,
      status: "expired",
      daysExpired: i * 5,
      plan: plan1Month,
    });
  }

  // 3 Frozen members
  for (let i = 1; i <= 3; i++) {
    await createMemberRecord({
      name: `Frozen Member ${i}`,
      phone: `9190400000${i.toString().padStart(2, "0")}`,
      status: "frozen",
      plan: plan3Months,
    });
  }

  // 2 Ended members
  for (let i = 1; i <= 2; i++) {
    await createMemberRecord({
      name: `Ended Member ${i}`,
      phone: `9190500000${i.toString().padStart(2, "0")}`,
      status: "ended",
      plan: plan1Month,
    });
  }

  // 3 No plan members
  for (let i = 1; i <= 3; i++) {
    await createMemberRecord({
      name: `NoPlan Member ${i}`,
      phone: `9190600000${i.toString().padStart(2, "0")}`,
      status: "none",
    });
  }

  // 5 with Dues
  const dueAmounts = [10000, 50000, 100000, 150000, 200000]; // ₹100, ₹500, ₹1000, ₹1500, ₹2000
  for (let i = 0; i < 5; i++) {
    await createMemberRecord({
      name: `Due Member ${i + 1}`,
      phone: `9190700000${(i + 1).toString().padStart(2, "0")}`,
      status: "active",
      plan: plan3Months,
      duesPaise: dueAmounts[i],
    });
  }

  // 2 Assigned to Trainer 1 (Coach Mike)
  const t1m1 = await createMemberRecord({
    name: "Coach Mike Client A",
    phone: "919080000001",
    trainerId: userTrainer1._id,
    status: "active",
    plan: plan3Months,
    portalRawToken: "alpha_test_portal_token_t1m1_2026_1234567890abcdef",
  });
  await createMemberRecord({
    name: "Coach Mike Client B",
    phone: "919080000002",
    trainerId: userTrainer1._id,
    status: "active",
    plan: plan3Months,
  });

  // 2 Assigned to Trainer 2 (Coach Sarah)
  await createMemberRecord({
    name: "Coach Sarah Client A",
    phone: "919080000003",
    trainerId: userTrainer2._id,
    status: "active",
    plan: plan3Months,
  });
  await createMemberRecord({
    name: "Coach Sarah Client B",
    phone: "919080000004",
    trainerId: userTrainer2._id,
    status: "active",
    plan: plan3Months,
  });

  // 4 Unassigned ("General Floor")
  for (let i = 1; i <= 4; i++) {
    await createMemberRecord({
      name: `General Floor Athlete ${i}`,
      phone: `9190900000${i.toString().padStart(2, "0")}`,
      trainerId: null,
      status: "active",
      plan: plan1Month,
    });
  }

  // 1 Member on Second Branch
  await createMemberRecord({
    name: "Second Branch Athlete",
    phone: "919099000001",
    branchId: branchSecond._id,
    status: "active",
    plan: plan1Month,
  });

  // 1 Member phone without country code
  await createMemberRecord({
    name: "Raw Phone Member",
    phone: "9876543210",
    status: "active",
    plan: plan1Month,
  });

  // 1 Member with no WhatsApp number
  await createMemberRecord({
    name: "No WhatsApp Member",
    phone: "919099000088",
    whatsapp: "",
    status: "active",
    plan: plan1Month,
  });

  // 1 Member with Tamil name and apostrophe
  await createMemberRecord({
    name: "திருநாவுக்கரசு O'Connor",
    phone: "918489902902",
    status: "active",
    plan: plan1Month,
  });

  // 1 Member on 3 Months WITHOUT admission fee
  await createMemberRecord({
    name: "Quarterly VIP Member",
    phone: "919099000099",
    status: "active",
    plan: plan3Months,
    hasAdmissionFee: false,
  });

  // 5. Seed Attendance (Today and past 14 days)
  console.log("Seeding attendance records...");
  const activeMembers = await Member.find({ gymId: gymA._id, isDeleted: false }).limit(10);
  for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
    const attDate = shiftDays(now, -dayOffset);
    // Checked in some members on dayOffset
    if (dayOffset <= 6) {
      // Recent check-ins
      for (const m of activeMembers.slice(0, 3)) {
        await Attendance.create({
          gymId: gymA._id,
          branchId: branchMain._id,
          memberId: m._id,
          checkInAt: attDate,
          source: "manual",
          checkedInBy: userReceptionist._id,
        });
      }
    }
    // Members activeMembers.slice(3) have no check-in for 7+ days (matches Missed 7+ days)
  }

  // 6. Seed 5 Products
  console.log("Seeding merchandise & supplements products...");
  await Product.create([
    {
      gymId: gymA._id,
      name: "Whey Protein Isolate 1kg",
      category: "supplement",
      price: 350000,
      cost: 280000,
      stock: 15,
      lowStockLevel: 5,
      isActive: true,
    },
    {
      gymId: gymA._id,
      name: "BCAA Energy 30 Servings",
      category: "supplement",
      price: 150000,
      cost: 100000,
      stock: 3, // Low stock!
      lowStockLevel: 5,
      isActive: true,
    },
    {
      gymId: gymA._id,
      name: "Alpha Shaker Bottle 700ml",
      category: "merchandise",
      price: 30000,
      cost: 15000,
      stock: 0, // Out of stock!
      lowStockLevel: 5,
      isActive: true,
    },
    {
      gymId: gymA._id,
      name: "Creatine Monohydrate 250g",
      category: "supplement",
      price: 120000,
      cost: 80000,
      stock: 20,
      lowStockLevel: 5,
      isActive: true,
    },
    {
      gymId: gymA._id,
      name: "Heavy Duty Lifting Straps",
      category: "gear",
      price: 40000,
      cost: 20000,
      stock: 10,
      lowStockLevel: 3,
      isActive: true,
    },
  ]);

  // 7. Seed 3 Leads
  console.log("Seeding leads...");
  await Lead.create([
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      name: "Ravi Kumar",
      phone: "919800000001",
      status: "contacted",
      followUpDate: shiftDays(now, -1), // Overdue follow-up!
      notes: "Interested in morning workouts",
    },
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      name: "Priya Sharma",
      phone: "919800000002",
      status: "trial",
      trialDate: shiftDays(now, 1),
      notes: "Trial scheduled for leg day",
    },
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      name: "Vijay Anand",
      phone: "919800000003",
      status: "new",
      followUpDate: shiftDays(now, 3),
      notes: "Walk-in inquiry yesterday",
    },
  ]);

  // 8. Seed Expenses
  console.log("Seeding expenses...");
  await Expense.create([
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      category: "rent",
      amount: 4000000, // ₹40,000
      date: now,
      note: "Monthly Gym Floor Rent",
      createdBy: userOwnerA._id,
    },
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      category: "electricity",
      amount: 850000, // ₹8,500
      date: now,
      note: "Electricity Bill (Air Conditioning)",
      createdBy: userManager1._id,
    },
    {
      gymId: gymA._id,
      branchId: branchMain._id,
      category: "maintenance",
      amount: 500000, // ₹5,000
      date: shiftDays(now, -35), // Last month
      note: "Cable Crossover Pulley Maintenance",
      createdBy: userManager1._id,
    },
  ]);

  // 9. Seed Payroll Run
  console.log("Seeding payroll run...");
  await PayrollRun.create({
    gymId: gymA._id,
    staffId: userTrainer1._id,
    month: "2026-11",
    baseSalary: 2500000, // ₹25,000
    commission: 300000, // ₹3,000
    deductions: 100000, // ₹1,000
    leaveDays: 1,
    netPay: 2700000, // ₹27,000
    status: "paid",
    paidAt: shiftDays(now, -3),
    paidBy: userOwnerA._id,
  });

  // 10. Seed Training: Workout Plan, Diet Plan, PAR-Q for Member t1m1
  console.log("Seeding training plans and PAR-Q...");
  await WorkoutPlan.create({
    gymId: gymA._id,
    memberId: t1m1._id,
    createdBy: userTrainer1._id,
    title: "Push-Pull-Legs Hypertrophy Routine",
    days: [
      {
        day: "Monday - Push",
        exercises: [
          { name: "Barbell Bench Press", sets: 4, reps: "8-10", notes: "Warm up with bar" },
          { name: "Incline DB Press", sets: 3, reps: "10-12" },
        ],
      },
    ],
  });

  await DietPlan.create({
    gymId: gymA._id,
    memberId: t1m1._id,
    createdBy: userTrainer1._id,
    title: "Lean Bulk High Protein Diet",
    meals: [
      {
        time: "08:00 AM",
        items: "4 whole eggs, 2 slices whole wheat toast, 1 banana",
        calories: 550,
        protein: 32,
      },
      {
        time: "01:00 PM",
        items: "200g grilled chicken breast, 1 cup brown rice, greens",
        calories: 650,
        protein: 55,
      },
    ],
  });

  const parqToken = crypto.randomBytes(24).toString("hex");
  await PARQForm.create({
    gymId: gymA._id,
    memberId: t1m1._id,
    token: parqToken,
    isCompleted: true,
    hasRisk: false,
    signatureName: "Coach Mike Client A",
    signedDate: shiftDays(now, -10),
    completedAt: shiftDays(now, -10),
    answers: [
      { questionIndex: 1, questionText: "Heart condition?", answer: false },
      { questionIndex: 2, questionText: "Chest pain during activity?", answer: false },
      { questionIndex: 3, questionText: "Chest pain without activity?", answer: false },
      { questionIndex: 4, questionText: "Loss of balance?", answer: false },
      { questionIndex: 5, questionText: "Bone or joint problem?", answer: false },
      { questionIndex: 6, questionText: "Prescribed drugs for BP?", answer: false },
      { questionIndex: 7, questionText: "Other reason not to exercise?", answer: false },
    ],
  });

  // 11. Seed Gym B Data (Strict Isolation Verification)
  console.log("Seeding Gym B data for tenancy isolation testing...");
  const gymBMember = await Member.create({
    gymId: gymB._id,
    branchId: branchGymB._id,
    memberCode: "OG-1001",
    name: "Gym B Isolated Athlete",
    phone: "919100000099",
    joinedAt: shiftDays(now, -10),
    isDeleted: false,
  });

  const gymBMembership = await Membership.create({
    gymId: gymB._id,
    branchId: branchGymB._id,
    memberId: gymBMember._id,
    planId: planGymB._id,
    planName: planGymB.name,
    durationDays: planGymB.durationDays,
    price: planGymB.price,
    taxPercent: planGymB.taxPercent || 18,
    discount: 0,
    finalAmount: planGymB.price,
    startDate: shiftDays(now, -10),
    endDate: shiftDays(now, 20),
    status: "active",
  });

  const gymBInvoice = await Invoice.create({
    gymId: gymB._id,
    branchId: branchGymB._id,
    memberId: gymBMember._id,
    invoiceNumber: "OG-1001",
    items: [{ description: "Gym B Basic", amount: 150000 }],
    totalAmount: 150000,
    paidAmount: 150000,
    balance: 0,
    status: "paid",
    dueDate: shiftDays(now, 7),
    shareToken: crypto.randomBytes(16).toString("hex"),
  });

  await Payment.create({
    gymId: gymB._id,
    branchId: branchGymB._id,
    memberId: gymBMember._id,
    invoiceId: gymBInvoice._id,
    paymentNumber: "OG-PAY-1001",
    amount: 150000,
    modes: [{ mode: "upi", amount: 150000 }],
    receivedBy: userOwnerB._id,
    receivedAt: shiftDays(now, -10),
    isVoid: false,
  });

  console.log("=========================================");
  console.log("TEST DATABASE SEEDING COMPLETED SUCCESSFULLY!");
  console.log(`Gym A ID: ${gymA._id} (Alpha Warriors Fitness)`);
  console.log(`Gym B ID: ${gymB._id} (Other Gym)`);
  console.log("=========================================");

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Test seed error:", err);
  process.exit(1);
});

import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User, Gym, Branch } from "@/models";
import { comparePassword, setSessionCookie } from "@/lib/auth";
import { loginSchema, sanitizePhone } from "@/lib/validation";

// Rate limiter tracking failed login attempts per IP and per account identifier
const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_IDENTIFIER_FAILURES = 10;
const MAX_IP_FAILURES = 50;

function isRateLimited(key: string, maxAttempts: number): boolean {
  const now = Date.now();
  const record = failedAttempts.get(key);
  if (!record || record.resetAt < now) {
    if (record) failedAttempts.delete(key);
    return false;
  }
  return record.count >= maxAttempts;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const record = failedAttempts.get(key);
  if (!record || record.resetAt < now) {
    failedAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    record.count += 1;
  }
}

function clearRateLimit(key: string): void {
  failedAttempts.delete(key);
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please enter your phone or email and password",
          },
        },
        { status: 422 }
      );
    }

    const { phoneOrEmail, password } = parsed.data;
    const cleanPhone = sanitizePhone(phoneOrEmail);
    const identifierKey = cleanPhone.length >= 10 ? cleanPhone : phoneOrEmail.toLowerCase().trim();

    if (isRateLimited(ip, MAX_IP_FAILURES) || isRateLimited(identifierKey, MAX_IDENTIFIER_FAILURES)) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many failed login attempts. Please try again after 15 minutes.",
          },
        },
        { status: 429 }
      );
    }

    await connectDB();

    const query = cleanPhone.length >= 10
      ? { $or: [{ phone: cleanPhone }, { email: phoneOrEmail.toLowerCase().trim() }] }
      : { email: phoneOrEmail.toLowerCase().trim() };

    const user = await User.findOne(query);

    if (!user) {
      recordFailedAttempt(ip);
      recordFailedAttempt(identifierKey);
      return NextResponse.json(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Invalid phone/email or password",
          },
        },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      recordFailedAttempt(ip);
      recordFailedAttempt(identifierKey);
      return NextResponse.json(
        {
          error: {
            code: "ACCOUNT_DEACTIVATED",
            message: "This account has been deactivated. Please contact your gym owner.",
          },
        },
        { status: 403 }
      );
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      recordFailedAttempt(ip);
      recordFailedAttempt(identifierKey);
      return NextResponse.json(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Invalid phone/email or password",
          },
        },
        { status: 401 }
      );
    }

    clearRateLimit(identifierKey);

    // Fetch gym and default branch
    const gym = await Gym.findById(user.gymId);
    let defaultBranch = null;
    if (user.branchIds && user.branchIds.length > 0) {
      defaultBranch = await Branch.findById(user.branchIds[0]);
    } else {
      defaultBranch = await Branch.findOne({ gymId: user.gymId, isDefault: true });
    }

    // Set cookie
    await setSessionCookie({
      userId: user._id.toString(),
      gymId: user.gymId.toString(),
      branchId: defaultBranch ? defaultBranch._id.toString() : undefined,
      role: user.role,
      name: user.name,
      phone: user.phone,
    });

    return NextResponse.json({
      data: {
        user: {
          id: user._id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          role: user.role,
        },
        gym: gym ? { id: gym._id, name: gym.name } : null,
        branch: defaultBranch ? { id: defaultBranch._id, name: defaultBranch.name } : null,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to sign in" } },
      { status: 500 }
    );
  }
}


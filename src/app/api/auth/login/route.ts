import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, setSessionCookie } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier || body.email || "").trim();
    const password = String(body.password || "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Email/mobile number and password are required." },
        { status: 400 }
      );
    }

    let user = null;
    if (identifier.includes("@")) {
      user = await prisma.user.findUnique({
        where: { email: identifier.toLowerCase() },
      });
    } else {
      const digits = identifier.replace(/\D/g, "");
      if (digits.length >= 10) {
        const last10 = digits.slice(-10);
        user = await prisma.user.findFirst({
          where: { phone: { endsWith: last10 } },
        });
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email/mobile number or password." },
        { status: 401 }
      );
    }

    if (!user.passwordHash) {
      return NextResponse.json(
        { error: "This account uses Google Sign-In. Please click Continue with Google." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email/mobile number or password." },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.loginEvent.create({
      data: {
        userId: user.id,
        method: identifier.includes("@") ? "email_password" : "phone_password",
        ipAddress: req.headers.get("x-forwarded-for") || null,
        userAgent: req.headers.get("user-agent") || null,
      },
    });

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Failed to sign in." },
      { status: 500 }
    );
  }
}

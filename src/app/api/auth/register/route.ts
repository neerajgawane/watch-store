import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const rawPhone = String(body.phone || "").trim();
    const phoneDigits = rawPhone.replace(/\D/g, "");
    const password = String(body.password || "");

    if (!name || !email || !email.includes("@") || password.length < 6) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 6 chars) are required." },
        { status: 400 }
      );
    }

    if (phoneDigits.length < 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    const last10 = phoneDigits.slice(-10);
    const existingPhone = await prisma.user.findFirst({
      where: { phone: { endsWith: last10 } },
    });
    if (existingPhone) {
      return NextResponse.json(
        { error: "An account with this mobile number already exists. Please sign in." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: rawPhone,
        passwordHash,
        loginProvider: "email",
        role: "CUSTOMER",
      },
    });

    await prisma.loginEvent.create({
      data: {
        userId: user.id,
        method: "email_signup",
        ipAddress: req.headers.get("x-forwarded-for") || null,
        userAgent: req.headers.get("user-agent") || null,
      },
    });

    return NextResponse.json({
      registered: true,
      email: user.email,
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Failed to register account." },
      { status: 500 }
    );
  }
}

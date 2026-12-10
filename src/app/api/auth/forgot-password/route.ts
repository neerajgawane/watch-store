import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { getAuthSecretKey, isValidEmail } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rl = checkRateLimit(`forgot:${ip}`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.passwordHash) {
      const token = await new SignJWT({
        purpose: "password_reset",
        userId: user.id,
        ver: user.passwordHash.slice(0, 12),
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("15m")
        .sign(getAuthSecretKey());

      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
      const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
      const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "RS WATCHES";

      const resendKey = process.env.RESEND_API_KEY;
      if (resendKey) {
        const fromEmail =
          process.env.RESEND_FROM_EMAIL || `${storeName} <onboarding@resend.dev>`;
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [user.email],
            subject: `Reset your ${storeName} password`,
            text: `Click the link below to reset your password (valid for 15 minutes):\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
          }),
        });
      } else if (process.env.NODE_ENV !== "production") {
        console.log("[DEV PASSWORD RESET LINK]:", resetUrl);
      }
    }

    return NextResponse.json({
      ok: true,
      message: "If an account exists for that email, a reset link has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Failed to process request." },
      { status: 500 }
    );
  }
}

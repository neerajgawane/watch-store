import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getAuthSecretKey, hashPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const token = String(body.token || "");
    const password = String(body.password || "");

    if (!token || password.length < 8) {
      return NextResponse.json(
        { error: "Valid reset token and password (min 8 chars) are required." },
        { status: 400 }
      );
    }

    const { payload } = await jwtVerify(token, getAuthSecretKey());
    if (payload.purpose !== "password_reset" || !payload.userId) {
      return NextResponse.json({ error: "Invalid reset link." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: String(payload.userId) },
    });

    if (!user || !user.passwordHash || user.passwordHash.slice(0, 12) !== payload.ver) {
      return NextResponse.json(
        { error: "Reset link has expired or already been used." },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(password);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid or expired reset link." },
      { status: 400 }
    );
  }
}

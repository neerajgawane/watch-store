import { NextResponse } from "next/server";
import {
  getSessionFast,
  normalizePhone,
  requireUser,
  setSessionCookie,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const session = await getSessionFast();
  if (!session) {
    return NextResponse.json({ user: null });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get("full") !== "1") {
    return NextResponse.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      },
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      loginProvider: true,
      createdAt: true,
      lastLoginAt: true,
      addresses: {
        orderBy: { createdAt: "desc" },
      },
      _count: {
        select: { orders: true },
      },
    },
  });

  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json();
    const name = String(body.name || "").trim();
    const rawPhone = String(body.phone || "").trim();
    const phone = rawPhone ? normalizePhone(rawPhone) : null;

    if (!name) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    }
    if (rawPhone && !phone) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    if (phone) {
      const taken = await prisma.user.findFirst({
        where: { phone, NOT: { id: session.userId } },
        select: { id: true },
      });
      if (taken) {
        return NextResponse.json(
          { error: "This mobile number is already linked to another account." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: session.userId },
      data: { name, phone },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        loginProvider: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    // Refresh JWT cookie so Navbar reflects updated name/role immediately
    await setSessionCookie({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}

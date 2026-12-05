import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  try {
    await requireAdmin();

    const customers = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        loginProvider: true,
        role: true,
        createdAt: true,
        lastLoginAt: true,
        orders: {
          select: {
            id: true,
            totalPaise: true,
            status: true,
          },
        },
        _count: {
          select: { loginEvents: true, orders: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ customers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("GET /api/admin/customers error:", err);
    return NextResponse.json({ error: "Failed to load customers." }, { status: 500 });
  }
}

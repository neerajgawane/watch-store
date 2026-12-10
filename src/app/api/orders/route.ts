import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    const session = await requireUser();
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope");

    const isAdminScope = scope === "admin" && session.role === "ADMIN";

    const orders = await prisma.order.findMany({
      where: isAdminScope ? {} : { userId: session.userId },
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        items: true,
        payments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            razorpayOrderId: true,
            razorpayPaymentId: true,
            amountPaise: true,
            currency: true,
            status: true,
            method: true,
            errorCode: true,
            errorDescription: true,
            createdAt: true,
            verifiedAt: true,
          },
        },
        refunds: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            razorpayRefundId: true,
            amountPaise: true,
            status: true,
            reason: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ orders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/orders error:", err);
    return NextResponse.json({ error: "Failed to load orders." }, { status: 500 });
  }
}

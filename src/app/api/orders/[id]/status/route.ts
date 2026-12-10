import { NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { transitionOrderStatus } from "@/lib/paymentSettlement";

const ALLOWED_STATUS_UPDATES: OrderStatus[] = [
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const status = body.status as OrderStatus;
    const courierName =
      body.courierName !== undefined
        ? String(body.courierName).trim() || null
        : undefined;
    const trackingNumber =
      body.trackingNumber !== undefined
        ? String(body.trackingNumber).trim() || null
        : undefined;

    if (!ALLOWED_STATUS_UPDATES.includes(status)) {
      return NextResponse.json(
        {
          error:
            "Invalid status update. Use /api/orders/[id]/refund for paid order refunds or cancellations.",
        },
        { status: 400 }
      );
    }

    const updated = await transitionOrderStatus({
      orderId: id,
      adminUserId: admin.userId,
      nextStatus: status,
      courierName,
      trackingNumber,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (msg === "ORDER_NOT_FOUND") {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (msg === "NO_ACCEPTED_CAPTURE") {
      return NextResponse.json(
        { error: "Cannot process an order without a verified captured payment." },
        { status: 409 }
      );
    }
    if (msg.startsWith("INVALID_TRANSITION:")) {
      const [, fromStatus, toStatus] = msg.split(":");
      return NextResponse.json(
        {
          error: `Transition from ${fromStatus} to ${toStatus} is not allowed. Paid orders must be refunded via /api/orders/[id]/refund.`,
        },
        { status: 409 }
      );
    }
    if (msg.startsWith("INSUFFICIENT_RESERVED_STOCK:")) {
      const name = msg.split(":")[1];
      return NextResponse.json(
        { error: `Insufficient reserved stock to ship ${name}.` },
        { status: 409 }
      );
    }
    console.error("PATCH /api/orders/[id]/status error:", err);
    return NextResponse.json(
      { error: "Failed to update order status." },
      { status: 500 }
    );
  }
}

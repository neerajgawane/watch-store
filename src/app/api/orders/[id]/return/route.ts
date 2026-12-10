import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { restockReturnedOrder } from "@/lib/paymentSettlement";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const notes = body.notes ? String(body.notes).trim() : undefined;

    const order = await restockReturnedOrder({
      orderId: id,
      adminUserId: admin.userId,
      notes,
    });

    return NextResponse.json({ order, restocked: true });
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
    if (msg === "ORDER_NOT_SHIPPED") {
      return NextResponse.json(
        { error: "Only shipped or delivered orders require return restocking." },
        { status: 409 }
      );
    }
    if (msg === "ALREADY_RESTOCKED") {
      return NextResponse.json(
        { error: "Returned inventory has already been restocked for this order." },
        { status: 409 }
      );
    }
    console.error("POST /api/orders/[id]/return error:", err);
    return NextResponse.json(
      { error: "Failed to restock returned order." },
      { status: 500 }
    );
  }
}

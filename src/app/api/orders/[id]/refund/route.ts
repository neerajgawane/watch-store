import { NextResponse, after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { requestAdminRefund } from "@/lib/paymentSettlement";
import { processOutboxJobsBatch } from "@/lib/outboxWorker";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();

    const idempotencyKey = String(body.idempotencyKey || "").trim();
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "idempotencyKey is required for refund requests." },
        { status: 400 }
      );
    }

    const amountPaise =
      body.amountPaise !== undefined ? Number(body.amountPaise) : undefined;
    const reason = body.reason ? String(body.reason).trim() : undefined;
    const cancelOrder = Boolean(body.cancelOrder);

    const { refund, deduplicated } = await requestAdminRefund({
      orderId: id,
      adminUserId: admin.userId,
      idempotencyKey,
      amountPaise,
      reason,
      cancelOrder,
    });

    after(async () => {
      await processOutboxJobsBatch(5);
    });

    return NextResponse.json({
      refund,
      deduplicated,
      queued: true,
    });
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
    if (msg === "ORDER_NOT_PAID" || msg === "NO_REFUNDABLE_PAYMENT") {
      return NextResponse.json(
        { error: "Order has no captured refundable payment." },
        { status: 409 }
      );
    }
    if (msg === "INVALID_REFUND_AMOUNT") {
      return NextResponse.json(
        { error: "Refund amount must be a positive integer in paise." },
        { status: 400 }
      );
    }
    if (msg.startsWith("REFUND_EXCEEDS_CAPTURED:")) {
      const remaining = msg.split(":")[1];
      return NextResponse.json(
        {
          error: `Requested refund exceeds remaining refundable amount (${remaining} paise).`,
        },
        { status: 409 }
      );
    }
    console.error("POST /api/orders/[id]/refund error:", err);
    return NextResponse.json(
      { error: "Failed to queue refund request." },
      { status: 500 }
    );
  }
}

import crypto from "crypto";
import { NextResponse, after } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import {
  processRazorpayRefundWebhook,
  recordFailedPaymentAttempt,
  settleCapturedPayment,
} from "@/lib/paymentSettlement";
import { processOutboxJobsBatch } from "@/lib/outboxWorker";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 400 }
      );
    }

    const event = JSON.parse(rawBody);
    const eventType = String(event.event || "");
    const eventId =
      req.headers.get("x-razorpay-event-id") ||
      crypto.createHash("sha256").update(rawBody).digest("hex");

    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      if (!paymentEntity?.order_id || !paymentEntity?.id) {
        return NextResponse.json({ received: true });
      }

      if (paymentEntity.status && paymentEntity.status !== "captured") {
        return NextResponse.json({ received: true, ignored: true });
      }

      const result = await settleCapturedPayment({
        razorpayOrderId: String(paymentEntity.order_id),
        razorpayPaymentId: String(paymentEntity.id),
        amountPaise: Number(paymentEntity.amount),
        currency: String(paymentEntity.currency || "INR"),
        method: paymentEntity.method ? String(paymentEntity.method) : null,
        paymentDetails: {
          bank: paymentEntity.bank || null,
          wallet: paymentEntity.wallet || null,
          vpa: paymentEntity.vpa || null,
          cardLast4: paymentEntity.card?.last4 || null,
          cardNetwork: paymentEntity.card?.network || null,
        },
        rawWebhookPayload: event,
        webhookEvent: { eventId, eventType },
        source: "webhook",
      });

      if (result.outcome === "duplicate_webhook") {
        return NextResponse.json({ received: true, duplicate: true });
      }

      if (
        result.shouldNotify ||
        result.outcome === "manual_intervention" ||
        result.outcome === "duplicate_payment_refund_queued" ||
        result.outcome === "amount_mismatch"
      ) {
        after(async () => {
          await processOutboxJobsBatch(5);
        });
      }
    } else if (eventType === "payment.failed") {
      const paymentEntity = event.payload?.payment?.entity;
      if (!paymentEntity?.order_id) {
        return NextResponse.json({ received: true });
      }

      const res = await recordFailedPaymentAttempt({
        razorpayOrderId: String(paymentEntity.order_id),
        razorpayPaymentId: String(paymentEntity.id || ""),
        method: paymentEntity.method ? String(paymentEntity.method) : null,
        errorCode: paymentEntity.error_code
          ? String(paymentEntity.error_code)
          : null,
        errorDescription: paymentEntity.error_description
          ? String(paymentEntity.error_description)
          : null,
        rawWebhookPayload: event,
        webhookEvent: { eventId, eventType },
      });

      if (res.duplicate) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } else if (
      eventType === "refund.processed" ||
      eventType === "refund.created" ||
      eventType === "refund.failed"
    ) {
      const refundEntity = event.payload?.refund?.entity;
      if (!refundEntity?.id || !refundEntity?.payment_id) {
        return NextResponse.json({ received: true });
      }

      const res = await processRazorpayRefundWebhook({
        razorpayRefundId: String(refundEntity.id),
        razorpayPaymentId: String(refundEntity.payment_id),
        amountPaise: Number(refundEntity.amount || 0),
        refundStatus: String(refundEntity.status || "processed"),
        idempotencyKeyHint: refundEntity.notes?.refundIdempotencyKey
          ? String(refundEntity.notes.refundIdempotencyKey)
          : null,
        rawWebhookPayload: event,
        webhookEvent: { eventId, eventType },
      });

      if (res.duplicate) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } else {
      return NextResponse.json({ received: true, ignored: true });
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

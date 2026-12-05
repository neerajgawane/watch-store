import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { sendOrderPaidNotifications } from "@/lib/notifications";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
    }

    const event = JSON.parse(rawBody);
    const eventType = event.event as string;
    const paymentEntity = event.payload?.payment?.entity;

    if (!paymentEntity?.order_id) {
      return NextResponse.json({ received: true });
    }

    const razorpayOrderId = String(paymentEntity.order_id);
    const razorpayPaymentId = String(paymentEntity.id || "");

    if (eventType === "payment.captured" || eventType === "order.paid") {
      let capturedOrderId: string | null = null;
      await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({
          where: { razorpayOrderId },
          include: { order: { include: { items: true } } },
        });
        if (!payment) return;

        // Idempotent check
        if (payment.status === "CAPTURED") {
          await tx.payment.update({
            where: { id: payment.id },
            data: { rawWebhookPayload: event },
          });
          return;
        }
        capturedOrderId = payment.orderId;

        // Atomically decrement stock
        for (const item of payment.order.items) {
          await tx.watch.updateMany({
            where: { id: item.watchId, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
        }

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            razorpayPaymentId: razorpayPaymentId || payment.razorpayPaymentId,
            status: "CAPTURED",
            method: paymentEntity.method || null,
            paymentDetails: {
              bank: paymentEntity.bank || null,
              wallet: paymentEntity.wallet || null,
              vpa: paymentEntity.vpa || null,
              cardLast4: paymentEntity.card?.last4 || null,
              cardNetwork: paymentEntity.card?.network || null,
            },
            rawWebhookPayload: event,
            verifiedAt: new Date(),
          },
        });

        await tx.order.update({
          where: { id: payment.orderId },
          data: { status: "PAID" },
        });

        await tx.auditLog.create({
          data: {
            action: "WEBHOOK_PAYMENT_CAPTURED",
            entityType: "Order",
            entityId: payment.orderId,
            metadata: { razorpayOrderId, razorpayPaymentId },
          },
        });
      });

      if (capturedOrderId) {
        await sendOrderPaidNotifications(capturedOrderId);
      }
    } else if (eventType === "payment.failed") {
      await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({ where: { razorpayOrderId } });
        if (!payment || payment.status === "CAPTURED") return;

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            razorpayPaymentId: razorpayPaymentId || null,
            status: "FAILED",
            method: paymentEntity.method || null,
            errorCode: paymentEntity.error_code || null,
            errorDescription: paymentEntity.error_description || null,
            rawWebhookPayload: event,
          },
        });

        await tx.order.update({
          where: { id: payment.orderId },
          data: { status: "FAILED" },
        });
      });
    } else if (eventType === "refund.processed") {
      await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({ where: { razorpayOrderId } });
        if (!payment) return;

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "REFUNDED",
            rawWebhookPayload: event,
          },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { status: "REFUNDED" },
        });
      });
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}

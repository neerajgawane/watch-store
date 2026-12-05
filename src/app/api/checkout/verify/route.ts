import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getRazorpayClient, verifyRazorpayCheckoutSignature } from "@/lib/razorpay";
import { sendOrderPaidNotifications } from "@/lib/notifications";

export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json();

    const razorpayOrderId = String(body.razorpay_order_id || "");
    const razorpayPaymentId = String(body.razorpay_payment_id || "");
    const razorpaySignature = String(body.razorpay_signature || "");

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { error: "Missing Razorpay verification fields." },
        { status: 400 }
      );
    }

    const isValid = verifyRazorpayCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Payment signature verification failed." },
        { status: 400 }
      );
    }

    // Fetch payment metadata from Razorpay (method, masked details)
    let method: string | null = null;
    let paymentDetails: Record<string, unknown> | null = null;
    try {
      const rzp = getRazorpayClient();
      const fetched = await rzp.payments.fetch(razorpayPaymentId);
      method = fetched.method || null;
      paymentDetails = {
        bank: fetched.bank || null,
        wallet: fetched.wallet || null,
        vpa: fetched.vpa || null,
        cardLast4: fetched.card?.last4 || null,
        cardNetwork: fetched.card?.network || null,
      };
    } catch {
      // Non-fatal if metadata fetch fails; signature is already verified
    }

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { razorpayOrderId },
        include: {
          order: { include: { items: true } },
        },
      });

      if (!payment || payment.userId !== session.userId) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      // Idempotent guard: if webhook or previous call already captured, return success
      if (payment.status === "CAPTURED") {
        return { order: payment.order, alreadyCaptured: true };
      }

      // Atomically decrement stock for each ordered watch
      for (const item of payment.order.items) {
        const updated = await tx.watch.updateMany({
          where: {
            id: item.watchId,
            stock: { gte: item.quantity },
          },
          data: {
            stock: { decrement: item.quantity },
          },
        });
        if (updated.count === 0) {
          throw new Error(`OUT_OF_STOCK:${item.watchNameSnapshot}`);
        }
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          razorpayPaymentId,
          razorpaySignature,
          status: "CAPTURED",
          method,
          paymentDetails: (paymentDetails as Prisma.InputJsonValue) ?? undefined,
          verifiedAt: new Date(),
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: payment.orderId },
        data: { status: "PAID" },
      });

      await tx.auditLog.create({
        data: {
          actorId: session.userId,
          action: "PAYMENT_CAPTURED",
          entityType: "Order",
          entityId: payment.orderId,
          metadata: { razorpayOrderId, razorpayPaymentId, method },
        },
      });

      return { order: updatedOrder, alreadyCaptured: false };
    });

    if (!result.alreadyCaptured) {
      await sendOrderPaidNotifications(result.order.id);
    }

    return NextResponse.json({
      verified: true,
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "PAYMENT_NOT_FOUND") {
      return NextResponse.json({ error: "Order record not found." }, { status: 404 });
    }
    if (msg.startsWith("OUT_OF_STOCK:")) {
      return NextResponse.json(
        {
          error: `${msg.replace("OUT_OF_STOCK:", "")} went out of stock during payment. Contact support for an immediate refund.`,
        },
        { status: 409 }
      );
    }
    console.error("Payment verification error:", err);
    return NextResponse.json(
      { error: "Failed to verify payment." },
      { status: 500 }
    );
  }
}

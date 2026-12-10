import { NextResponse, after } from "next/server";
import { requireUser } from "@/lib/auth";
import { getRazorpayClient, verifyRazorpayCheckoutSignature } from "@/lib/razorpay";
import { settleCapturedPayment } from "@/lib/paymentSettlement";
import { processOutboxJobsBatch } from "@/lib/outboxWorker";

export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json();

    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body.razorpay_signature || "").trim();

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

    // Fetch authoritative payment state from Razorpay API
    let fetched: {
      id: string;
      order_id?: string;
      status: string;
      amount: number | string;
      currency?: string;
      method?: string;
      bank?: string | null;
      wallet?: string | null;
      vpa?: string | null;
      card?: { last4?: string; network?: string } | null;
    };
    try {
      const rzp = getRazorpayClient();
      fetched = (await rzp.payments.fetch(razorpayPaymentId)) as typeof fetched;
    } catch (fetchErr) {
      console.error("Razorpay payment fetch failed:", fetchErr);
      return NextResponse.json(
        {
          error:
            "Unable to confirm payment status with Razorpay right now. Your order will auto-confirm shortly if captured.",
        },
        { status: 502 }
      );
    }

    if (fetched.order_id && fetched.order_id !== razorpayOrderId) {
      return NextResponse.json(
        { error: "Payment does not belong to this order." },
        { status: 400 }
      );
    }

    if (fetched.status !== "captured") {
      return NextResponse.json(
        {
          error:
            fetched.status === "authorized"
              ? "Payment is authorized and awaiting capture. Please check My Orders shortly."
              : `Payment was not captured (status: ${fetched.status}).`,
        },
        { status: 409 }
      );
    }

    const paymentDetails = {
      bank: fetched.bank || null,
      wallet: fetched.wallet || null,
      vpa: fetched.vpa || null,
      cardLast4: fetched.card?.last4 || null,
      cardNetwork: fetched.card?.network || null,
    };

    const result = await settleCapturedPayment({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      amountPaise: Number(fetched.amount),
      currency: String(fetched.currency || "INR"),
      method: fetched.method || null,
      paymentDetails,
      actorId: session.userId,
      expectedUserId: session.userId,
      source: "verify",
    });

    if (result.outcome === "not_found") {
      return NextResponse.json(
        { error: "Order record not found." },
        { status: 404 }
      );
    }

    if (result.outcome === "amount_mismatch") {
      return NextResponse.json(
        { error: "Payment amount or currency mismatch." },
        { status: 400 }
      );
    }

    if (
      result.shouldNotify ||
      result.outcome === "manual_intervention" ||
      result.outcome === "duplicate_payment_refund_queued"
    ) {
      after(async () => {
        await processOutboxJobsBatch(5);
      });
    }

    if (
      result.outcome === "manual_intervention" ||
      result.outcome === "duplicate_payment_refund_queued"
    ) {
      return NextResponse.json(
        {
          error:
            result.outcome === "duplicate_payment_refund_queued"
              ? "This order was already paid; a refund for the duplicate payment has been queued."
              : "Your reservation expired before payment completed and the timepiece is unavailable. An automatic refund has been queued.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      verified: true,
      orderId: result.orderId,
      orderNumber: result.orderNumber,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "PAYMENT_NOT_FOUND") {
      return NextResponse.json(
        { error: "Order record not found." },
        { status: 404 }
      );
    }
    if (msg === "AMOUNT_MISMATCH") {
      return NextResponse.json(
        { error: "Payment amount or currency mismatch." },
        { status: 400 }
      );
    }
    console.error("Payment verification error:", err);
    return NextResponse.json(
      { error: "Failed to verify payment." },
      { status: 500 }
    );
  }
}

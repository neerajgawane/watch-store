import { NextResponse } from "next/server";
import { requireUser, normalizePhone } from "@/lib/auth";
import { getRazorpayClient } from "@/lib/razorpay";
import {
  attachRazorpayOrder,
  cancelFailedOrderCreation,
  reserveStockAndCreatePendingOrder,
} from "@/lib/paymentSettlement";

interface CartItemInput {
  watchId: string;
  quantity: number;
}

export async function POST(req: Request) {
  let reservedOrderId: string | null = null;
  try {
    const session = await requireUser();
    const body = await req.json();

    const items: CartItemInput[] = Array.isArray(body.items) ? body.items : [];
    const shipping = body.shipping || {};

    if (items.length === 0) {
      return NextResponse.json({ error: "Your bag is empty." }, { status: 400 });
    }

    const fullName = String(shipping.fullName || "").trim();
    const rawPhone = String(shipping.phone || "").trim();
    const phone = normalizePhone(rawPhone);
    const line1 = String(shipping.line1 || "").trim();
    const line2 = String(shipping.line2 || "").trim();
    const city = String(shipping.city || "").trim();
    const state = String(shipping.state || "").trim();
    const pincode = String(shipping.pincode || "").trim();

    if (!fullName || !rawPhone || !line1 || !city || !state || !pincode) {
      return NextResponse.json(
        { error: "Complete shipping address and phone number are required." },
        { status: 400 }
      );
    }

    if (fullName.length > 100 || line1.length > 200 || line2.length > 200 || city.length > 80 || state.length > 80) {
      return NextResponse.json(
        { error: "Shipping address fields exceed maximum allowed length." },
        { status: 400 }
      );
    }

    if (!phone || phone.length !== 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit Indian PIN code." },
        { status: 400 }
      );
    }

    // 1. Reclaim expired reservations, atomically reserve stock, and create PENDING Order
    const order = await reserveStockAndCreatePendingOrder({
      userId: session.userId,
      items,
      shipping: { fullName, phone, line1, line2, city, state, pincode },
      saveAddress: Boolean(body.saveAddress),
    });
    reservedOrderId = order.id;

    // 2. Create Razorpay Order on server
    const razorpay = getRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: order.totalPaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: session.userId,
      },
    });

    // 3. Link Razorpay Order ID and create initial Payment attempt row
    await attachRazorpayOrder({
      orderId: order.id,
      userId: session.userId,
      razorpayOrderId: rzpOrder.id,
      amountPaise: order.totalPaise,
    });

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzpOrder.id,
      amountPaise: order.totalPaise,
      currency: "INR",
      reservedUntil: order.reservedUntil,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    // Release reserved stock if Razorpay order creation failed after DB reservation
    if (reservedOrderId) {
      await cancelFailedOrderCreation(reservedOrderId).catch((releaseErr) =>
        console.error("Failed to release stock after Razorpay error:", releaseErr)
      );
    }

    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Please sign in to complete your purchase." },
        { status: 401 }
      );
    }
    if (msg === "INVALID_QUANTITY") {
      return NextResponse.json(
        { error: "Quantity must be between 1 and 10 per timepiece." },
        { status: 400 }
      );
    }
    if (msg === "WATCH_UNAVAILABLE") {
      return NextResponse.json(
        { error: "One of the selected timepieces is no longer available." },
        { status: 400 }
      );
    }
    if (msg.startsWith("OUT_OF_STOCK:")) {
      const [, name, stock] = msg.split(":");
      return NextResponse.json(
        {
          error: `Insufficient stock for ${name}. Only ${stock} left.`,
        },
        { status: 409 }
      );
    }
    console.error("Create Razorpay order error:", err);
    return NextResponse.json(
      { error: "Failed to initiate checkout. Please try again." },
      { status: 500 }
    );
  }
}

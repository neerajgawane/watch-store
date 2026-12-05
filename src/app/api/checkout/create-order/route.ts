import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getRazorpayClient } from "@/lib/razorpay";
import { generateOrderNumber } from "@/lib/format";

interface CartItemInput {
  watchId: string;
  quantity: number;
}

export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json();

    const items: CartItemInput[] = Array.isArray(body.items) ? body.items : [];
    const shipping = body.shipping || {};

    if (items.length === 0) {
      return NextResponse.json({ error: "Your bag is empty." }, { status: 400 });
    }

    const fullName = String(shipping.fullName || "").trim();
    const phone = String(shipping.phone || "").trim();
    const line1 = String(shipping.line1 || "").trim();
    const line2 = String(shipping.line2 || "").trim();
    const city = String(shipping.city || "").trim();
    const state = String(shipping.state || "").trim();
    const pincode = String(shipping.pincode || "").trim();

    if (!fullName || !phone || !line1 || !city || !state || !pincode) {
      return NextResponse.json(
        { error: "Complete shipping address and phone number are required." },
        { status: 400 }
      );
    }

    // 1. Fetch authoritative watch prices & stock from DB (NEVER trust client prices)
    const watchIds = items.map((i) => String(i.watchId));
    const watches = await prisma.watch.findMany({
      where: { id: { in: watchIds }, isActive: true },
    });

    const watchMap = new Map(watches.map((w) => [w.id, w]));

    let totalPaise = 0;
    const orderItemsData: Array<{
      watchId: string;
      watchNameSnapshot: string;
      watchImageSnapshot: string | null;
      unitPricePaise: number;
      quantity: number;
    }> = [];

    for (const item of items) {
      const qty = Math.floor(Number(item.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json({ error: "Invalid quantity." }, { status: 400 });
      }
      const watch = watchMap.get(item.watchId);
      if (!watch) {
        return NextResponse.json(
          { error: "One of the selected timepieces is no longer available." },
          { status: 400 }
        );
      }
      if (watch.stock < qty) {
        return NextResponse.json(
          { error: `Insufficient stock for ${watch.name}. Only ${watch.stock} left.` },
          { status: 409 }
        );
      }

      totalPaise += watch.pricePaise * qty;
      orderItemsData.push({
        watchId: watch.id,
        watchNameSnapshot: watch.name,
        watchImageSnapshot: watch.images[0] || null,
        unitPricePaise: watch.pricePaise,
        quantity: qty,
      });
    }

    const orderNumber = generateOrderNumber();

    // 2. Create Razorpay Order on server
    const razorpay = getRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: totalPaise,
      currency: "INR",
      receipt: orderNumber,
      notes: {
        orderNumber,
        userId: session.userId,
      },
    });

    // 3. Save address + pending order + payment attempt in DB
    const shippingSnapshot = {
      fullName,
      phone,
      line1,
      line2,
      city,
      state,
      pincode,
    };

    const order = await prisma.$transaction(async (tx) => {
      if (body.saveAddress) {
        await tx.address.create({
          data: {
            userId: session.userId,
            fullName,
            phone,
            line1,
            line2: line2 || null,
            city,
            state,
            pincode,
          },
        });
      }

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: session.userId,
          status: "PENDING",
          totalPaise,
          shippingAddressSnapshot: shippingSnapshot,
          items: { create: orderItemsData },
        },
      });

      await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          userId: session.userId,
          razorpayOrderId: rzpOrder.id,
          amountPaise: totalPaise,
          currency: "INR",
          status: "CREATED",
        },
      });

      return createdOrder;
    });

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzpOrder.id,
      amountPaise: totalPaise,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Please sign in to complete your purchase." },
        { status: 401 }
      );
    }
    console.error("Create Razorpay order error:", err);
    return NextResponse.json(
      { error: "Failed to initiate checkout. Please try again." },
      { status: 500 }
    );
  }
}

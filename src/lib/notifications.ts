import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/format";

export async function sendOrderPaidNotifications(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { name: true, email: true, phone: true } },
        items: true,
        payments: {
          where: { status: "CAPTURED" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!order) return;

    const addr = order.shippingAddressSnapshot as {
      fullName?: string;
      phone?: string;
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      pincode?: string;
    };

    const itemsSummary = order.items
      .map((i) => `• ${i.quantity}x ${i.watchNameSnapshot} (${formatINR(i.unitPricePaise)})`)
      .join("\n");

    const paymentId = order.payments[0]?.razorpayPaymentId || "Verified";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "CHRONO ATELIER";

    const tasks: Promise<unknown>[] = [];

    // 1. Instant Telegram Push to Shop Owner (Free)
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
    if (botToken && chatId) {
      const telegramText = [
        `🔔 New Paid Order — ${storeName}`,
        ``,
        `Order: ${order.orderNumber}`,
        `Amount: ${formatINR(order.totalPaise)}`,
        `Payment ID: ${paymentId}`,
        ``,
        `Items:`,
        itemsSummary,
        ``,
        `Customer: ${addr.fullName || order.user.name}`,
        `Phone: ${addr.phone || order.user.phone || "N/A"}`,
        `Ship To: ${addr.line1 || ""}${addr.line2 ? ", " + addr.line2 : ""}, ${addr.city || ""}, ${addr.state || ""} - ${addr.pincode || ""}`,
        ``,
        `Manage Order: ${appUrl}/admin`,
      ].join("\n");

      tasks.push(
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: telegramText,
          }),
        })
      );
    }

    // 2. Email Alerts via Resend (Owner + Customer)
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || `${storeName} <onboarding@resend.dev>`;
      const adminEmail =
        process.env.ADMIN_NOTIFICATION_EMAIL || process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

      // Email to Shop Owner
      if (adminEmail) {
        tasks.push(
          fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [adminEmail],
              subject: `New Paid Order ${order.orderNumber} — ${formatINR(order.totalPaise)}`,
              text: [
                `New order received on ${storeName}!`,
                ``,
                `Order: ${order.orderNumber}`,
                `Total Paid: ${formatINR(order.totalPaise)}`,
                `Razorpay Payment ID: ${paymentId}`,
                ``,
                `Items:`,
                itemsSummary,
                ``,
                `Customer: ${addr.fullName || order.user.name} (${order.user.email})`,
                `Phone: ${addr.phone || order.user.phone || "N/A"}`,
                `Address: ${addr.line1 || ""}${addr.line2 ? ", " + addr.line2 : ""}, ${addr.city || ""}, ${addr.state || ""} - ${addr.pincode || ""}`,
                ``,
                `Open Admin Console to mark Shipped: ${appUrl}/admin`,
              ].join("\n"),
            }),
          })
        );
      }

      // Receipt Email to Customer
      if (order.user.email) {
        tasks.push(
          fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [order.user.email],
              subject: `Order Confirmed — ${order.orderNumber} (${storeName})`,
              text: [
                `Dear ${order.user.name},`,
                ``,
                `Thank you for your acquisition with ${storeName}. Your payment has been verified.`,
                ``,
                `Order Number: ${order.orderNumber}`,
                `Amount Paid: ${formatINR(order.totalPaise)}`,
                `Payment ID: ${paymentId}`,
                ``,
                `Items:`,
                itemsSummary,
                ``,
                `Track your order anytime at: ${appUrl}/orders`,
              ].join("\n"),
            }),
          })
        );
      }
    }

    await Promise.allSettled(tasks);
  } catch (err) {
    console.error("Notification dispatch error (non-fatal):", err);
  }
}

export async function sendOpsAlertNotification(
  title: string,
  details: Record<string, unknown>
): Promise<void> {
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "CHRONO ATELIER";
  const bodyText = `[OPS ALERT — ${storeName}] ${title}\n${JSON.stringify(details, null, 2)}`;

  const tasks: Promise<unknown>[] = [];
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  if (botToken && chatId) {
    tasks.push(
      fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: bodyText }),
      })
    );
  }

  const resendKey = process.env.RESEND_API_KEY;
  const adminEmail =
    process.env.ADMIN_NOTIFICATION_EMAIL || process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  if (resendKey && adminEmail) {
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || `${storeName} <onboarding@resend.dev>`;
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [adminEmail],
          subject: `[OPS ALERT] ${title} — ${storeName}`,
          text: bodyText,
        }),
      })
    );
  }

  await Promise.allSettled(tasks);
}

import { OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateOrderNumber } from "@/lib/format";

export const RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 minutes

type Tx = Prisma.TransactionClient;

function sortByWatchId<T extends { watchId: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.watchId.localeCompare(b.watchId));
}

function isRetryableTxError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return err.code === "P2034";
  }
  return false;
}

export async function withTxRetry<T>(
  fn: (tx: Tx) => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        maxWait: 5000,
        timeout: 10000,
      });
    } catch (err) {
      if (isRetryableTxError(err) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 30 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw new Error("TX_RETRY_EXHAUSTED");
}

/**
 * Atomically releases reservedStock for a single order at most once,
 * constrained by allowedFromStatuses and stockReservedAt != null.
 */
export async function releaseOrderStockOnce(
  tx: Tx,
  orderId: string,
  allowedFromStatuses: OrderStatus[],
  nextStatus: OrderStatus,
  auditAction: string,
  auditMetadata?: Record<string, unknown>
): Promise<boolean> {
  const claimed = await tx.order.updateMany({
    where: {
      id: orderId,
      status: { in: allowedFromStatuses },
      stockReservedAt: { not: null },
      stockReleasedAt: null,
    },
    data: {
      status: nextStatus,
      stockReleasedAt: new Date(),
    },
  });

  if (claimed.count === 0) {
    return false;
  }

  const items = await tx.orderItem.findMany({
    where: { orderId },
    orderBy: { watchId: "asc" },
    select: { watchId: true, quantity: true },
  });

  for (const item of items) {
    await tx.$executeRaw`
      UPDATE "Watch"
      SET "reservedStock" = "reservedStock" - ${item.quantity},
          "updatedAt" = NOW()
      WHERE "id" = ${item.watchId}
        AND "reservedStock" >= ${item.quantity}
    `;
  }

  await tx.auditLog.create({
    data: {
      action: auditAction,
      entityType: "Order",
      entityId: orderId,
      metadata: (auditMetadata as Prisma.InputJsonValue) ?? undefined,
    },
  });

  return true;
}

/**
 * Scheduled expiry worker helper: releases expired PENDING orders in batches.
 * Restores reservedStock for ALL OrderItems of each expired order.
 */
export async function releaseExpiredReservationsBatch(limit = 50): Promise<number> {
  const now = new Date();
  const candidates = await prisma.order.findMany({
    where: {
      status: "PENDING",
      reservedUntil: { lt: now },
      stockReservedAt: { not: null },
      stockReleasedAt: null,
    },
    select: { id: true, orderNumber: true },
    orderBy: { reservedUntil: "asc" },
    take: limit,
  });

  let releasedCount = 0;
  for (const ord of candidates) {
    const released = await withTxRetry(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${ord.id} FOR UPDATE`;
      const fresh = await tx.order.findUnique({
        where: { id: ord.id },
        select: { status: true, reservedUntil: true, stockReleasedAt: true },
      });
      if (
        !fresh ||
        fresh.status !== "PENDING" ||
        !fresh.reservedUntil ||
        fresh.reservedUntil >= new Date() ||
        fresh.stockReleasedAt !== null
      ) {
        return false;
      }
      return releaseOrderStockOnce(
        tx,
        ord.id,
        ["PENDING"],
        "EXPIRED",
        "RESERVATION_EXPIRED",
        { orderNumber: ord.orderNumber }
      );
    });
    if (released) releasedCount++;
  }

  return releasedCount;
}

export interface ReserveOrderInput {
  userId: string;
  items: Array<{ watchId: string; quantity: number }>;
  shipping: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  saveAddress: boolean;
  checkoutKey?: string;
  checkoutFingerprint?: string;
}

export async function reserveStockAndCreatePendingOrder(
  input: ReserveOrderInput
) {
  const aggregatedMap = new Map<string, number>();
  for (const item of input.items) {
    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 10) {
      throw new Error("INVALID_QUANTITY");
    }
    const id = String(item.watchId);
    aggregatedMap.set(id, (aggregatedMap.get(id) || 0) + qty);
  }

  const aggregatedItems = sortByWatchId(
    Array.from(aggregatedMap.entries()).map(([watchId, quantity]) => ({
      watchId,
      quantity,
    }))
  );

  for (const item of aggregatedItems) {
    if (item.quantity > 10) {
      throw new Error("INVALID_QUANTITY");
    }
  }

  const watchIds = aggregatedItems.map((i) => i.watchId);
  const reservedUntil = new Date(Date.now() + RESERVATION_TTL_MS);

  for (let attempt = 0; attempt < 5; attempt++) {
    const orderNumber = generateOrderNumber();
    try {
      return await withTxRetry(async (tx) => {
        const watches = await tx.watch.findMany({
          where: { id: { in: watchIds }, isActive: true },
          select: {
            id: true,
            name: true,
            pricePaise: true,
            physicalStock: true,
            reservedStock: true,
            images: true,
          },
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

        // Atomic SQL reservation in deterministic watchId order
        for (const item of aggregatedItems) {
          const watch = watchMap.get(item.watchId);
          if (!watch) {
            throw new Error("WATCH_UNAVAILABLE");
          }

          const reserved = await tx.$queryRaw<Array<{ id: string }>>`
            UPDATE "Watch"
            SET "reservedStock" = "reservedStock" + ${item.quantity},
                "updatedAt" = NOW()
            WHERE "id" = ${watch.id}
              AND "isActive" = true
              AND ("physicalStock" - "reservedStock") >= ${item.quantity}
            RETURNING "id"
          `;

          if (reserved.length === 0) {
            const avail = Math.max(0, watch.physicalStock - watch.reservedStock);
            throw new Error(`OUT_OF_STOCK:${watch.name}:${avail}`);
          }

          totalPaise += watch.pricePaise * item.quantity;
          orderItemsData.push({
            watchId: watch.id,
            watchNameSnapshot: watch.name,
            watchImageSnapshot: watch.images[0] || null,
            unitPricePaise: watch.pricePaise,
            quantity: item.quantity,
          });
        }

        if (input.saveAddress) {
          const existingAddr = await tx.address.findFirst({
            where: {
              userId: input.userId,
              line1: input.shipping.line1,
              pincode: input.shipping.pincode,
              phone: input.shipping.phone,
            },
            select: { id: true },
          });
          if (!existingAddr) {
            await tx.address.create({
              data: {
                userId: input.userId,
                fullName: input.shipping.fullName,
                phone: input.shipping.phone,
                line1: input.shipping.line1,
                line2: input.shipping.line2 || null,
                city: input.shipping.city,
                state: input.shipping.state,
                pincode: input.shipping.pincode,
              },
            });
          }
        }

        const now = new Date();
        const order = await tx.order.create({
          data: {
            orderNumber,
            userId: input.userId,
            checkoutKey: input.checkoutKey || null,
            checkoutFingerprint: input.checkoutFingerprint || null,
            status: "PENDING",
            totalPaise,
            stockReservedAt: now,
            reservedUntil,
            stockReleasedAt: null,
            shippingAddressSnapshot: {
              fullName: input.shipping.fullName,
              phone: input.shipping.phone,
              line1: input.shipping.line1,
              line2: input.shipping.line2 || "",
              city: input.shipping.city,
              state: input.shipping.state,
              pincode: input.shipping.pincode,
            },
            items: { create: orderItemsData },
          },
        });

        return order;
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const target = err.meta?.target;
        if (Array.isArray(target) && target.includes("orderNumber") && attempt < 4) {
          continue;
        }
      }
      throw err;
    }
  }

  throw new Error("ORDER_NUMBER_COLLISION");
}

export async function attachRazorpayOrder(params: {
  orderId: string;
  userId: string;
  razorpayOrderId: string;
  amountPaise: number;
}) {
  return withTxRetry(async (tx) => {
    await tx.order.update({
      where: { id: params.orderId },
      data: { razorpayOrderId: params.razorpayOrderId },
    });

    await tx.payment.create({
      data: {
        orderId: params.orderId,
        userId: params.userId,
        razorpayOrderId: params.razorpayOrderId,
        amountPaise: params.amountPaise,
        currency: "INR",
        status: "CREATED",
      },
    });
  });
}

export async function cancelFailedOrderCreation(orderId: string) {
  await withTxRetry(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    await releaseOrderStockOnce(
      tx,
      orderId,
      ["PENDING"],
      "CANCELLED",
      "RAZORPAY_ORDER_CREATE_FAILED"
    );
  });
}

export interface SettleCapturedPaymentInput {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string | null;
  amountPaise: number;
  currency: string;
  method?: string | null;
  paymentDetails?: Record<string, unknown> | null;
  rawWebhookPayload?: unknown;
  webhookEvent?: {
    eventId: string;
    eventType: string;
  };
  actorId?: string | null;
  expectedUserId?: string;
  source: "verify" | "webhook";
}

export interface SettleCapturedPaymentResult {
  outcome:
    | "captured"
    | "already_captured"
    | "duplicate_webhook"
    | "duplicate_payment_refund_queued"
    | "manual_intervention"
    | "parked"
    | "amount_mismatch"
    | "not_found";
  orderId?: string;
  orderNumber?: string;
  shouldNotify: boolean;
}

async function enqueueOutboxJob(
  tx: Tx,
  params: {
    type: "AUTO_REFUND" | "ADMIN_REFUND" | "PAID_NOTIFICATION" | "OPS_ALERT";
    idempotencyKey: string;
    orderId?: string | null;
    payload: Record<string, unknown>;
  }
) {
  await tx.outboxJob.createMany({
    data: [
      {
        type: params.type,
        idempotencyKey: params.idempotencyKey,
        orderId: params.orderId ?? null,
        payload: params.payload as Prisma.InputJsonValue,
      },
    ],
    skipDuplicates: true,
  });
}

async function queueAutoRefundInTx(
  tx: Tx,
  params: {
    paymentId: string;
    orderId: string;
    orderNumber: string;
    razorpayPaymentId: string;
    amountPaise: number;
    reason: string;
  }
) {
  const idempotencyKey = `auto_refund:${params.razorpayPaymentId}`;
  await tx.refund.createMany({
    data: [
      {
        paymentId: params.paymentId,
        orderId: params.orderId,
        idempotencyKey,
        amountPaise: params.amountPaise,
        status: "REQUESTED",
        reason: params.reason,
        requestedBy: "system",
      },
    ],
    skipDuplicates: true,
  });

  await enqueueOutboxJob(tx, {
    type: "AUTO_REFUND",
    idempotencyKey,
    orderId: params.orderId,
    payload: {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      paymentId: params.paymentId,
      razorpayPaymentId: params.razorpayPaymentId,
      amountPaise: params.amountPaise,
      reason: params.reason,
    },
  });
}

async function upsertCapturedPaymentRow(
  tx: Tx,
  params: {
    orderId: string;
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string | null;
    amountPaise: number;
    currency: string;
    method?: string | null;
    paymentDetails?: Record<string, unknown> | null;
    rawWebhookPayload?: unknown;
    isAcceptedCapture: boolean;
  }
) {
  const existing = await tx.payment.findUnique({
    where: { razorpayPaymentId: params.razorpayPaymentId },
  });

  if (existing) {
    const alreadySettled =
      existing.status === "CAPTURED" ||
      existing.status === "PARTIALLY_REFUNDED" ||
      existing.status === "REFUNDED";

    if (alreadySettled) {
      if (params.rawWebhookPayload !== undefined || params.razorpaySignature) {
        await tx.payment.update({
          where: { id: existing.id },
          data: {
            ...(params.razorpaySignature && !existing.razorpaySignature
              ? { razorpaySignature: params.razorpaySignature }
              : {}),
            ...(params.rawWebhookPayload !== undefined
              ? { rawWebhookPayload: params.rawWebhookPayload as Prisma.InputJsonValue }
              : {}),
          },
        });
      }
      return { payment: existing, wasAlreadySettled: true };
    }

    const updated = await tx.payment.update({
      where: { id: existing.id },
      data: {
        status: "CAPTURED",
        isAcceptedCapture: existing.isAcceptedCapture || params.isAcceptedCapture,
        razorpaySignature: params.razorpaySignature || existing.razorpaySignature,
        method: params.method ?? existing.method,
        paymentDetails:
          (params.paymentDetails as Prisma.InputJsonValue) ??
          (existing.paymentDetails as Prisma.InputJsonValue) ??
          undefined,
        rawWebhookPayload:
          params.rawWebhookPayload !== undefined
            ? (params.rawWebhookPayload as Prisma.InputJsonValue)
            : (existing.rawWebhookPayload as Prisma.InputJsonValue) ?? undefined,
        verifiedAt: existing.verifiedAt || new Date(),
      },
    });
    return { payment: updated, wasAlreadySettled: false };
  }

  const unusedPlaceholder = await tx.payment.findFirst({
    where: {
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: null,
      status: "CREATED",
    },
    orderBy: { createdAt: "asc" },
  });

  if (unusedPlaceholder) {
    const updated = await tx.payment.update({
      where: { id: unusedPlaceholder.id },
      data: {
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature ?? undefined,
        status: "CAPTURED",
        isAcceptedCapture: params.isAcceptedCapture,
        method: params.method ?? null,
        paymentDetails: (params.paymentDetails as Prisma.InputJsonValue) ?? undefined,
        rawWebhookPayload:
          params.rawWebhookPayload !== undefined
            ? (params.rawWebhookPayload as Prisma.InputJsonValue)
            : undefined,
        verifiedAt: new Date(),
      },
    });
    return { payment: updated, wasAlreadySettled: false };
  }

  const created = await tx.payment.create({
    data: {
      orderId: params.orderId,
      userId: params.userId,
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature ?? undefined,
      amountPaise: params.amountPaise,
      currency: params.currency,
      status: "CAPTURED",
      isAcceptedCapture: params.isAcceptedCapture,
      method: params.method ?? null,
      paymentDetails: (params.paymentDetails as Prisma.InputJsonValue) ?? undefined,
      rawWebhookPayload:
        params.rawWebhookPayload !== undefined
          ? (params.rawWebhookPayload as Prisma.InputJsonValue)
          : undefined,
      verifiedAt: new Date(),
    },
  });
  return { payment: created, wasAlreadySettled: false };
}

export async function settleCapturedPayment(
  input: SettleCapturedPaymentInput
): Promise<SettleCapturedPaymentResult> {
  return withTxRetry(async (tx) => {
    // 1. Non-aborting webhook event deduplication (ON CONFLICT DO NOTHING)
    if (input.webhookEvent) {
      const inserted = await tx.webhookEvent.createMany({
        data: [
          {
            eventId: input.webhookEvent.eventId,
            eventType: input.webhookEvent.eventType,
            status: "PROCESSED",
            razorpayOrderId: input.razorpayOrderId,
            razorpayPaymentId: input.razorpayPaymentId,
          },
        ],
        skipDuplicates: true,
      });

      if (inserted.count === 0) {
        return { outcome: "duplicate_webhook", shouldNotify: false };
      }
    }

    // 2. Locate Order ID (Order.razorpayOrderId or fallback Payment row)
    let orderLookup = await tx.order.findUnique({
      where: { razorpayOrderId: input.razorpayOrderId },
      select: { id: true },
    });

    if (!orderLookup) {
      const fallbackPayment = await tx.payment.findFirst({
        where: { razorpayOrderId: input.razorpayOrderId },
        select: { orderId: true },
      });
      if (fallbackPayment) {
        orderLookup = { id: fallbackPayment.orderId };
      }
    }

    if (!orderLookup) {
      if (input.webhookEvent) {
        await tx.webhookEvent.update({
          where: { eventId: input.webhookEvent.eventId },
          data: {
            status: "PARKED",
            payload: input.rawWebhookPayload as Prisma.InputJsonValue,
            errorReason: "ORDER_NOT_FOUND_YET",
          },
        });
        return { outcome: "parked", shouldNotify: false };
      }
      return { outcome: "not_found", shouldNotify: false };
    }

    // 3. Global lock ordering: lock Order row FOR UPDATE first
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderLookup.id} FOR UPDATE`;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderLookup.id },
      include: { items: { orderBy: { watchId: "asc" } } },
    });

    if (input.expectedUserId && order.userId !== input.expectedUserId) {
      throw new Error("PAYMENT_NOT_FOUND");
    }

    // 4. Amount & currency validation
    if (
      input.amountPaise !== order.totalPaise ||
      input.currency.toUpperCase() !== "INR"
    ) {
      if (input.webhookEvent) {
        await tx.webhookEvent.update({
          where: { eventId: input.webhookEvent.eventId },
          data: {
            status: "FAILED_PERMANENT",
            errorReason: `AMOUNT_MISMATCH: expected ${order.totalPaise}, got ${input.amountPaise} ${input.currency}`,
            payload: input.rawWebhookPayload as Prisma.InputJsonValue,
          },
        });
        await enqueueOutboxJob(tx, {
          type: "OPS_ALERT",
          idempotencyKey: `amount_mismatch:${input.razorpayPaymentId}`,
          orderId: order.id,
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            razorpayPaymentId: input.razorpayPaymentId,
            expectedPaise: order.totalPaise,
            actualPaise: input.amountPaise,
            currency: input.currency,
          },
        });
        return { outcome: "amount_mismatch", orderId: order.id, shouldNotify: false };
      }
      throw new Error("AMOUNT_MISMATCH");
    }

    // 5. Check if order already has an accepted capture
    const existingAccepted = await tx.payment.findFirst({
      where: { orderId: order.id, isAcceptedCapture: true },
      select: { id: true, razorpayPaymentId: true },
    });

    // Case A: Same payment already accepted, or order already paid with another payment
    if (
      existingAccepted ||
      order.status === "PAID" ||
      order.status === "PROCESSING" ||
      order.status === "SHIPPED" ||
      order.status === "DELIVERED"
    ) {
      if (existingAccepted?.razorpayPaymentId === input.razorpayPaymentId) {
        await upsertCapturedPaymentRow(tx, {
          orderId: order.id,
          userId: order.userId,
          razorpayOrderId: input.razorpayOrderId,
          razorpayPaymentId: input.razorpayPaymentId,
          razorpaySignature: input.razorpaySignature,
          amountPaise: input.amountPaise,
          currency: input.currency,
          method: input.method,
          paymentDetails: input.paymentDetails,
          rawWebhookPayload: input.rawWebhookPayload,
          isAcceptedCapture: true,
        });
        return {
          outcome: "already_captured",
          orderId: order.id,
          orderNumber: order.orderNumber,
          shouldNotify: false,
        };
      }

      // Second distinct captured payment (pay_2) on an already-paid order
      const { payment: dupPayment, wasAlreadySettled } = await upsertCapturedPaymentRow(
        tx,
        {
          orderId: order.id,
          userId: order.userId,
          razorpayOrderId: input.razorpayOrderId,
          razorpayPaymentId: input.razorpayPaymentId,
          razorpaySignature: input.razorpaySignature,
          amountPaise: input.amountPaise,
          currency: input.currency,
          method: input.method,
          paymentDetails: input.paymentDetails,
          rawWebhookPayload: input.rawWebhookPayload,
          isAcceptedCapture: false,
        }
      );

      if (!wasAlreadySettled) {
        await queueAutoRefundInTx(tx, {
          paymentId: dupPayment.id,
          orderId: order.id,
          orderNumber: order.orderNumber,
          razorpayPaymentId: input.razorpayPaymentId,
          amountPaise: input.amountPaise,
          reason: "Duplicate captured payment on already-paid order",
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId ?? null,
            action: "DUPLICATE_PAYMENT_AUTO_REFUND_QUEUED",
            entityType: "Order",
            entityId: order.id,
            metadata: {
              razorpayOrderId: input.razorpayOrderId,
              razorpayPaymentId: input.razorpayPaymentId,
              acceptedPaymentId: existingAccepted?.razorpayPaymentId ?? null,
            },
          },
        });
      }

      return {
        outcome: "duplicate_payment_refund_queued",
        orderId: order.id,
        orderNumber: order.orderNumber,
        shouldNotify: false,
      };
    }

    // Case B: Active PENDING reservation -> settle as PAID
    if (order.status === "PENDING" && order.stockReleasedAt === null) {
      await upsertCapturedPaymentRow(tx, {
        orderId: order.id,
        userId: order.userId,
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
        amountPaise: input.amountPaise,
        currency: input.currency,
        method: input.method,
        paymentDetails: input.paymentDetails,
        rawWebhookPayload: input.rawWebhookPayload,
        isAcceptedCapture: true,
      });

      await tx.order.update({
        where: { id: order.id },
        data: { status: "PAID" },
      });

      await enqueueOutboxJob(tx, {
        type: "PAID_NOTIFICATION",
        idempotencyKey: `paid_notif:${order.id}`,
        orderId: order.id,
        payload: { orderId: order.id },
      });

      await tx.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          action:
            input.source === "webhook"
              ? "WEBHOOK_PAYMENT_CAPTURED"
              : "PAYMENT_CAPTURED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            razorpayOrderId: input.razorpayOrderId,
            razorpayPaymentId: input.razorpayPaymentId,
            method: input.method ?? null,
          },
        },
      });

      return {
        outcome: "captured",
        orderId: order.id,
        orderNumber: order.orderNumber,
        shouldNotify: true,
      };
    }

    // Case C: EXPIRED order -> attempt atomic re-reservation for ALL OrderItems
    if (order.status === "EXPIRED") {
      const reReserved: Array<{ watchId: string; quantity: number }> = [];
      let failedWatchName: string | null = null;

      for (const item of order.items) {
        const res = await tx.$queryRaw<Array<{ id: string }>>`
          UPDATE "Watch"
          SET "reservedStock" = "reservedStock" + ${item.quantity},
              "updatedAt" = NOW()
          WHERE "id" = ${item.watchId}
            AND "isActive" = true
            AND ("physicalStock" - "reservedStock") >= ${item.quantity}
          RETURNING "id"
        `;
        if (res.length === 0) {
          failedWatchName = item.watchNameSnapshot;
          break;
        }
        reReserved.push({ watchId: item.watchId, quantity: item.quantity });
      }

      if (!failedWatchName) {
        await upsertCapturedPaymentRow(tx, {
          orderId: order.id,
          userId: order.userId,
          razorpayOrderId: input.razorpayOrderId,
          razorpayPaymentId: input.razorpayPaymentId,
          razorpaySignature: input.razorpaySignature,
          amountPaise: input.amountPaise,
          currency: input.currency,
          method: input.method,
          paymentDetails: input.paymentDetails,
          rawWebhookPayload: input.rawWebhookPayload,
          isAcceptedCapture: true,
        });

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "PAID",
            stockReservedAt: new Date(),
            stockReleasedAt: null,
          },
        });

        await enqueueOutboxJob(tx, {
          type: "PAID_NOTIFICATION",
          idempotencyKey: `paid_notif:${order.id}`,
          orderId: order.id,
          payload: { orderId: order.id },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId ?? null,
            action: "LATE_PAYMENT_CAPTURED_RE_RESERVED",
            entityType: "Order",
            entityId: order.id,
            metadata: {
              razorpayOrderId: input.razorpayOrderId,
              razorpayPaymentId: input.razorpayPaymentId,
            },
          },
        });

        return {
          outcome: "captured",
          orderId: order.id,
          orderNumber: order.orderNumber,
          shouldNotify: true,
        };
      }

      // Roll back partial re-reservations in tx
      for (const item of reReserved) {
        await tx.$executeRaw`
          UPDATE "Watch"
          SET "reservedStock" = "reservedStock" - ${item.quantity},
              "updatedAt" = NOW()
          WHERE "id" = ${item.watchId}
            AND "reservedStock" >= ${item.quantity}
        `;
      }

      const { payment: lateFailPayment } = await upsertCapturedPaymentRow(tx, {
        orderId: order.id,
        userId: order.userId,
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
        amountPaise: input.amountPaise,
        currency: input.currency,
        method: input.method,
        paymentDetails: input.paymentDetails,
        rawWebhookPayload: input.rawWebhookPayload,
        isAcceptedCapture: false,
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "MANUAL_INTERVENTION",
          notes: `Late payment after expiry; insufficient stock or inactive item (${failedWatchName}).`,
        },
      });

      await queueAutoRefundInTx(tx, {
        paymentId: lateFailPayment.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        razorpayPaymentId: input.razorpayPaymentId,
        amountPaise: input.amountPaise,
        reason: `Late payment after expiry: ${failedWatchName} unavailable`,
      });

      await tx.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          action: "LATE_PAYMENT_OUT_OF_STOCK",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            razorpayOrderId: input.razorpayOrderId,
            razorpayPaymentId: input.razorpayPaymentId,
            failedWatchName,
          },
        },
      });

      return {
        outcome: "manual_intervention",
        orderId: order.id,
        orderNumber: order.orderNumber,
        shouldNotify: false,
      };
    }

    // Case D: CANCELLED / FAILED / REFUNDED / MANUAL_INTERVENTION -> NEVER auto-re-reserve
    const { payment: nonReservablePay } = await upsertCapturedPaymentRow(tx, {
      orderId: order.id,
      userId: order.userId,
      razorpayOrderId: input.razorpayOrderId,
      razorpayPaymentId: input.razorpayPaymentId,
      razorpaySignature: input.razorpaySignature,
      amountPaise: input.amountPaise,
      currency: input.currency,
      method: input.method,
      paymentDetails: input.paymentDetails,
      rawWebhookPayload: input.rawWebhookPayload,
      isAcceptedCapture: false,
    });

    if (order.status !== "REFUNDED") {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "MANUAL_INTERVENTION",
          notes: `Late payment captured on ${order.status} order; auto-refund queued.`,
        },
      });
    }

    await queueAutoRefundInTx(tx, {
      paymentId: nonReservablePay.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayPaymentId: input.razorpayPaymentId,
      amountPaise: input.amountPaise,
      reason: `Late payment on ${order.status} order`,
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: "LATE_PAYMENT_ON_NON_RESERVABLE_ORDER",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          previousStatus: order.status,
          razorpayOrderId: input.razorpayOrderId,
          razorpayPaymentId: input.razorpayPaymentId,
        },
      },
    });

    return {
      outcome: "manual_intervention",
      orderId: order.id,
      orderNumber: order.orderNumber,
      shouldNotify: false,
    };
  });
}

/**
 * Records a failed payment attempt WITHOUT releasing stock or cancelling a PENDING order.
 */
export async function recordFailedPaymentAttempt(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  method?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
  rawWebhookPayload?: unknown;
  webhookEvent?: {
    eventId: string;
    eventType: string;
  };
}): Promise<{ duplicate: boolean; parked?: boolean }> {
  return withTxRetry(async (tx) => {
    if (params.webhookEvent) {
      const inserted = await tx.webhookEvent.createMany({
        data: [
          {
            eventId: params.webhookEvent.eventId,
            eventType: params.webhookEvent.eventType,
            status: "PROCESSED",
            razorpayOrderId: params.razorpayOrderId,
            razorpayPaymentId: params.razorpayPaymentId || null,
          },
        ],
        skipDuplicates: true,
      });
      if (inserted.count === 0) {
        return { duplicate: true };
      }
    }

    let orderLookup = await tx.order.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
      select: { id: true, userId: true, totalPaise: true },
    });

    if (!orderLookup) {
      const fallback = await tx.payment.findFirst({
        where: { razorpayOrderId: params.razorpayOrderId },
        select: { orderId: true, userId: true, amountPaise: true },
      });
      if (fallback) {
        orderLookup = {
          id: fallback.orderId,
          userId: fallback.userId,
          totalPaise: fallback.amountPaise,
        };
      }
    }

    if (!orderLookup) {
      if (params.webhookEvent) {
        await tx.webhookEvent.update({
          where: { eventId: params.webhookEvent.eventId },
          data: {
            status: "PARKED",
            payload: params.rawWebhookPayload as Prisma.InputJsonValue,
            errorReason: "ORDER_NOT_FOUND_YET",
          },
        });
        return { duplicate: false, parked: true };
      }
      return { duplicate: false };
    }

    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderLookup.id} FOR UPDATE`;

    if (params.razorpayPaymentId) {
      const existing = await tx.payment.findUnique({
        where: { razorpayPaymentId: params.razorpayPaymentId },
      });

      if (existing) {
        if (
          existing.status === "CAPTURED" ||
          existing.status === "PARTIALLY_REFUNDED" ||
          existing.status === "REFUNDED"
        ) {
          return { duplicate: false };
        }
        await tx.payment.update({
          where: { id: existing.id },
          data: {
            status: "FAILED",
            method: params.method ?? existing.method,
            errorCode: params.errorCode ?? existing.errorCode,
            errorDescription: params.errorDescription ?? existing.errorDescription,
            rawWebhookPayload:
              params.rawWebhookPayload !== undefined
                ? (params.rawWebhookPayload as Prisma.InputJsonValue)
                : undefined,
          },
        });
        return { duplicate: false };
      }
    }

    const unusedPlaceholder = await tx.payment.findFirst({
      where: {
        razorpayOrderId: params.razorpayOrderId,
        razorpayPaymentId: null,
        status: "CREATED",
      },
      orderBy: { createdAt: "asc" },
    });

    if (unusedPlaceholder) {
      await tx.payment.update({
        where: { id: unusedPlaceholder.id },
        data: {
          razorpayPaymentId: params.razorpayPaymentId || null,
          status: "FAILED",
          method: params.method ?? null,
          errorCode: params.errorCode ?? null,
          errorDescription: params.errorDescription ?? null,
          rawWebhookPayload:
            params.rawWebhookPayload !== undefined
              ? (params.rawWebhookPayload as Prisma.InputJsonValue)
              : undefined,
        },
      });
    } else {
      await tx.payment.create({
        data: {
          orderId: orderLookup.id,
          userId: orderLookup.userId,
          razorpayOrderId: params.razorpayOrderId,
          razorpayPaymentId: params.razorpayPaymentId || null,
          amountPaise: orderLookup.totalPaise,
          currency: "INR",
          status: "FAILED",
          method: params.method ?? null,
          errorCode: params.errorCode ?? null,
          errorDescription: params.errorDescription ?? null,
          rawWebhookPayload:
            params.rawWebhookPayload !== undefined
              ? (params.rawWebhookPayload as Prisma.InputJsonValue)
              : undefined,
        },
      });
    }

    return { duplicate: false };
  });
}

function normalizeWebhookRefundStatus(rawStatus: string): "PENDING" | "PROCESSED" | "FAILED" {
  const s = rawStatus.toLowerCase();
  if (s === "processed") return "PROCESSED";
  if (s === "failed") return "FAILED";
  return "PENDING";
}

const REFUND_RANK: Record<string, number> = {
  REQUESTED: 1,
  PENDING: 2,
  FAILED: 3,
  PROCESSED: 4,
};

/**
 * Processes Razorpay refund webhooks in strict Order -> Payment -> Watch lock order.
 * Only refunds of the accepted capture drive normal Order refund transitions and pre-shipment restocking.
 */
export async function processRazorpayRefundWebhook(params: {
  razorpayRefundId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  refundStatus: string;
  idempotencyKeyHint?: string | null;
  rawWebhookPayload?: unknown;
  webhookEvent?: {
    eventId: string;
    eventType: string;
  };
}): Promise<{ duplicate: boolean; parked?: boolean }> {
  return withTxRetry(async (tx) => {
    if (params.webhookEvent) {
      const inserted = await tx.webhookEvent.createMany({
        data: [
          {
            eventId: params.webhookEvent.eventId,
            eventType: params.webhookEvent.eventType,
            status: "PROCESSED",
            razorpayPaymentId: params.razorpayPaymentId,
          },
        ],
        skipDuplicates: true,
      });
      if (inserted.count === 0) {
        return { duplicate: true };
      }
    }

    const paymentLookup = await tx.payment.findUnique({
      where: { razorpayPaymentId: params.razorpayPaymentId },
      select: { id: true, orderId: true },
    });

    if (!paymentLookup) {
      if (params.webhookEvent) {
        await tx.webhookEvent.update({
          where: { eventId: params.webhookEvent.eventId },
          data: {
            status: "PARKED",
            payload: params.rawWebhookPayload as Prisma.InputJsonValue,
            errorReason: "PAYMENT_NOT_FOUND_YET",
          },
        });
        return { duplicate: false, parked: true };
      }
      return { duplicate: false };
    }

    // Strict global lock order: Order -> Payment
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${paymentLookup.orderId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${paymentLookup.id} FOR UPDATE`;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: paymentLookup.orderId },
    });
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentLookup.id },
    });

    const incomingStatus = normalizeWebhookRefundStatus(params.refundStatus);
    const existingRefund =
      (await tx.refund.findUnique({
        where: { razorpayRefundId: params.razorpayRefundId },
      })) ||
      (params.idempotencyKeyHint
        ? await tx.refund.findUnique({
            where: { idempotencyKey: params.idempotencyKeyHint },
          })
        : null);

    if (existingRefund) {
      const currentRank = REFUND_RANK[existingRefund.status] || 0;
      const nextRank = REFUND_RANK[incomingStatus] || 0;
      await tx.refund.update({
        where: { id: existingRefund.id },
        data: {
          razorpayRefundId: params.razorpayRefundId,
          amountPaise: params.amountPaise || existingRefund.amountPaise,
          status: nextRank >= currentRank ? incomingStatus : existingRefund.status,
        },
      });
    } else {
      await tx.refund.create({
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          razorpayRefundId: params.razorpayRefundId,
          idempotencyKey: `rzp_refund:${params.razorpayRefundId}`,
          amountPaise: params.amountPaise,
          status: incomingStatus,
          reason: "Razorpay refund webhook",
        },
      });
    }

    if (incomingStatus !== "PROCESSED") {
      return { duplicate: false };
    }

    const agg = await tx.refund.aggregate({
      where: { paymentId: payment.id, status: "PROCESSED" },
      _sum: { amountPaise: true },
    });
    const totalRefunded = agg._sum.amountPaise || 0;

    if (totalRefunded >= payment.amountPaise) {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "REFUNDED",
          rawWebhookPayload:
            params.rawWebhookPayload !== undefined
              ? (params.rawWebhookPayload as Prisma.InputJsonValue)
              : undefined,
        },
      });

      // Duplicate payment refund isolation:
      // Only accepted capture (or MANUAL_INTERVENTION with no accepted capture) updates order/stock.
      if (payment.isAcceptedCapture) {
        if (order.shippedAt === null) {
          await releaseOrderStockOnce(
            tx,
            order.id,
            ["PAID", "PROCESSING", "MANUAL_INTERVENTION"],
            "REFUNDED",
            "REFUND_FULL_RESTOCK",
            { razorpayRefundId: params.razorpayRefundId, totalRefunded }
          );
        } else {
          // SHIPPED / DELIVERED: never auto-restock
          await tx.order.updateMany({
            where: {
              id: order.id,
              status: { in: ["SHIPPED", "DELIVERED", "PAID", "PROCESSING"] },
            },
            data: { status: "REFUNDED" },
          });
          await tx.auditLog.create({
            data: {
              action: "REFUND_FULL_POST_SHIPMENT_NO_RESTOCK",
              entityType: "Order",
              entityId: order.id,
              metadata: { razorpayRefundId: params.razorpayRefundId, totalRefunded },
            },
          });
        }
      } else if (order.status === "MANUAL_INTERVENTION") {
        const hasAccepted = await tx.payment.findFirst({
          where: { orderId: order.id, isAcceptedCapture: true },
          select: { id: true },
        });
        if (!hasAccepted) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: "REFUNDED" },
          });
        }
      }
    } else if (totalRefunded > 0 && payment.status !== "REFUNDED") {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "PARTIALLY_REFUNDED",
          rawWebhookPayload:
            params.rawWebhookPayload !== undefined
              ? (params.rawWebhookPayload as Prisma.InputJsonValue)
              : undefined,
        },
      });
    }

    return { duplicate: false };
  });
}

export interface ReplayParkedResult {
  claimed: number;
  processed: number;
  reParked: number;
  failedPermanent: number;
}

/**
 * Claims PARKED webhook events using FOR UPDATE SKIP LOCKED and replays them.
 * Recovers stale REPLAYING rows (> 2 minutes old) before claiming.
 */
export async function replayParkedWebhooksBatch(
  limit = 25
): Promise<ReplayParkedResult> {
  // 1. Recover stale REPLAYING rows whose worker crashed
  await prisma.$executeRaw`
    UPDATE "WebhookEvent"
    SET "status" = 'PARKED'
    WHERE "status" = 'REPLAYING'
      AND "processedAt" < NOW() - INTERVAL '2 minutes'
  `;

  // 2. Claim PARKED rows atomically without blocking concurrent workers
  const claimedRows = await prisma.$queryRaw<
    Array<{
      id: string;
      eventId: string;
      eventType: string;
      payload: unknown;
      attempts: number;
    }>
  >`
    UPDATE "WebhookEvent"
    SET "status" = 'REPLAYING',
        "attempts" = "attempts" + 1,
        "processedAt" = NOW()
    WHERE "id" IN (
      SELECT "id"
      FROM "WebhookEvent"
      WHERE "status" = 'PARKED'
      ORDER BY "processedAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "eventId", "eventType", "payload", "attempts"
  `;

  let processed = 0;
  let reParked = 0;
  let failedPermanent = 0;

  for (const row of claimedRows) {
    const event = row.payload as Record<string, unknown> | null;
    if (!event) {
      await prisma.webhookEvent.update({
        where: { id: row.id },
        data: { status: "FAILED_PERMANENT", errorReason: "MISSING_PAYLOAD" },
      });
      failedPermanent++;
      continue;
    }

    try {
      let stillMissing = false;
      let permanentErr: string | null = null;

      if (row.eventType === "payment.captured" || row.eventType === "order.paid") {
        const pay = (event.payload as { payment?: { entity?: Record<string, unknown> } })
          ?.payment?.entity;
        if (!pay?.order_id || !pay?.id) {
          permanentErr = "MALFORMED_PAYMENT_ENTITY";
        } else {
          const res = await settleCapturedPayment({
            razorpayOrderId: String(pay.order_id),
            razorpayPaymentId: String(pay.id),
            amountPaise: Number(pay.amount),
            currency: String(pay.currency || "INR"),
            method: pay.method ? String(pay.method) : null,
            rawWebhookPayload: event,
            source: "webhook",
          });
          if (res.outcome === "not_found" || res.outcome === "parked") {
            stillMissing = true;
          } else if (res.outcome === "amount_mismatch") {
            permanentErr = "AMOUNT_MISMATCH";
          }
        }
      } else if (row.eventType === "payment.failed") {
        const pay = (event.payload as { payment?: { entity?: Record<string, unknown> } })
          ?.payment?.entity;
        if (!pay?.order_id) {
          permanentErr = "MALFORMED_PAYMENT_ENTITY";
        } else {
          const res = await recordFailedPaymentAttempt({
            razorpayOrderId: String(pay.order_id),
            razorpayPaymentId: String(pay.id || ""),
            method: pay.method ? String(pay.method) : null,
            errorCode: pay.error_code ? String(pay.error_code) : null,
            errorDescription: pay.error_description
              ? String(pay.error_description)
              : null,
            rawWebhookPayload: event,
          });
          if (res.parked) stillMissing = true;
        }
      } else if (
        row.eventType === "refund.processed" ||
        row.eventType === "refund.created" ||
        row.eventType === "refund.failed"
      ) {
        const rfnd = (event.payload as { refund?: { entity?: Record<string, unknown> } })
          ?.refund?.entity;
        if (!rfnd?.id || !rfnd?.payment_id) {
          permanentErr = "MALFORMED_REFUND_ENTITY";
        } else {
          const notes = rfnd.notes as Record<string, unknown> | undefined;
          const res = await processRazorpayRefundWebhook({
            razorpayRefundId: String(rfnd.id),
            razorpayPaymentId: String(rfnd.payment_id),
            amountPaise: Number(rfnd.amount || 0),
            refundStatus: String(rfnd.status || "processed"),
            idempotencyKeyHint: notes?.refundIdempotencyKey
              ? String(notes.refundIdempotencyKey)
              : null,
            rawWebhookPayload: event,
          });
          if (res.parked) stillMissing = true;
        }
      } else {
        permanentErr = `UNHANDLED_EVENT:${row.eventType}`;
      }

      if (permanentErr) {
        await prisma.webhookEvent.update({
          where: { id: row.id },
          data: { status: "FAILED_PERMANENT", errorReason: permanentErr },
        });
        failedPermanent++;
      } else if (stillMissing) {
        if (row.attempts >= 10) {
          await prisma.$transaction(async (tx) => {
            await tx.webhookEvent.update({
              where: { id: row.id },
              data: {
                status: "FAILED_PERMANENT",
                errorReason: "PARKED_MAX_ATTEMPTS_EXCEEDED",
              },
            });
            await enqueueOutboxJob(tx, {
              type: "OPS_ALERT",
              idempotencyKey: `parked_webhook_dead:${row.eventId}`,
              payload: {
                eventId: row.eventId,
                eventType: row.eventType,
                attempts: row.attempts,
              },
            });
          });
          failedPermanent++;
        } else {
          await prisma.webhookEvent.update({
            where: { id: row.id },
            data: { status: "PARKED" },
          });
          reParked++;
        }
      } else {
        await prisma.webhookEvent.update({
          where: { id: row.id },
          data: { status: "PROCESSED", errorReason: null },
        });
        processed++;
      }
    } catch (err) {
      if (err instanceof Error && err.message === "AMOUNT_MISMATCH") {
        await prisma.webhookEvent.update({
          where: { id: row.id },
          data: { status: "FAILED_PERMANENT", errorReason: "AMOUNT_MISMATCH" },
        });
        failedPermanent++;
      } else {
        await prisma.webhookEvent.update({
          where: { id: row.id },
          data: {
            status: "PARKED",
            errorReason: err instanceof Error ? err.message : "REPLAY_ERROR",
          },
        });
        reParked++;
      }
    }
  }

  return {
    claimed: claimedRows.length,
    processed,
    reParked,
    failedPermanent,
  };
}

/**
 * Admin / System refund initiation with strict Order -> Payment lock ordering
 * and aggregate cap enforcement across REQUESTED + PENDING + PROCESSED refunds.
 */
export async function requestAdminRefund(params: {
  orderId: string;
  adminUserId: string;
  idempotencyKey: string;
  amountPaise?: number;
  reason?: string;
  cancelOrder?: boolean;
}) {
  if (!params.idempotencyKey || !params.idempotencyKey.trim()) {
    throw new Error("IDEMPOTENCY_KEY_REQUIRED");
  }
  const idempotencyKey = params.idempotencyKey.trim();

  return withTxRetry(async (tx) => {
    const existingByKey = await tx.refund.findUnique({
      where: { idempotencyKey },
    });
    if (existingByKey) {
      return { refund: existingByKey, deduplicated: true };
    }

    // Strict global lock order: Order -> Payment
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${params.orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
    });
    if (!order) {
      throw new Error("ORDER_NOT_FOUND");
    }

    if (
      order.status === "PENDING" ||
      order.status === "EXPIRED" ||
      order.status === "FAILED"
    ) {
      throw new Error("ORDER_NOT_PAID");
    }

    // Prefer accepted capture; allow MANUAL_INTERVENTION fallback only if no accepted capture exists
    let targetPayment = await tx.payment.findFirst({
      where: {
        orderId: order.id,
        isAcceptedCapture: true,
        status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] },
      },
      orderBy: { createdAt: "asc" },
    });

    if (!targetPayment && order.status === "MANUAL_INTERVENTION") {
      targetPayment = await tx.payment.findFirst({
        where: {
          orderId: order.id,
          status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] },
        },
        orderBy: { createdAt: "asc" },
      });
    }

    if (!targetPayment || !targetPayment.razorpayPaymentId) {
      throw new Error("NO_REFUNDABLE_PAYMENT");
    }

    await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${targetPayment.id} FOR UPDATE`;

    const committedAgg = await tx.refund.aggregate({
      where: {
        paymentId: targetPayment.id,
        status: { in: ["REQUESTED", "PENDING", "PROCESSED"] },
      },
      _sum: { amountPaise: true },
    });

    const alreadyCommitted = committedAgg._sum.amountPaise || 0;
    const remainingRefundable = targetPayment.amountPaise - alreadyCommitted;

    if (remainingRefundable <= 0) {
      throw new Error("REFUND_EXCEEDS_CAPTURED:0");
    }

    const requestedAmount =
      params.amountPaise !== undefined
        ? Math.floor(Number(params.amountPaise))
        : remainingRefundable;

    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      throw new Error("INVALID_REFUND_AMOUNT");
    }

    if (requestedAmount > remainingRefundable) {
      throw new Error(`REFUND_EXCEEDS_CAPTURED:${remainingRefundable}`);
    }

    const reason = (params.reason || "Admin initiated refund").trim();

    const refund = await tx.refund.create({
      data: {
        paymentId: targetPayment.id,
        orderId: order.id,
        idempotencyKey,
        amountPaise: requestedAmount,
        status: "REQUESTED",
        reason,
        requestedBy: params.adminUserId,
      },
    });

    // Keep PAID/PROCESSING status while refund is pending; mark cancelRequestedAt if requested
    if (params.cancelOrder && !order.cancelRequestedAt) {
      await tx.order.update({
        where: { id: order.id },
        data: { cancelRequestedAt: new Date() },
      });
    }

    await enqueueOutboxJob(tx, {
      type: "ADMIN_REFUND",
      idempotencyKey,
      orderId: order.id,
      payload: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentId: targetPayment.id,
        razorpayPaymentId: targetPayment.razorpayPaymentId,
        amountPaise: requestedAmount,
        reason,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.adminUserId,
        action: "ADMIN_REFUND_REQUESTED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          refundId: refund.id,
          idempotencyKey,
          amountPaise: requestedAmount,
          reason,
        },
      },
    });

    return { refund, deduplicated: false };
  });
}

const VALID_ADMIN_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ["CANCELLED"],
  PAID: ["PROCESSING"],
  PROCESSING: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
};

/**
 * Enforces valid admin order status transitions and atomic stock movements.
 */
export async function transitionOrderStatus(params: {
  orderId: string;
  adminUserId: string;
  nextStatus: OrderStatus;
  courierName?: string | null;
  trackingNumber?: string | null;
}) {
  return withTxRetry(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${params.orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { items: { orderBy: { watchId: "asc" } } },
    });

    if (!order) {
      throw new Error("ORDER_NOT_FOUND");
    }

    const allowed = VALID_ADMIN_TRANSITIONS[order.status] || [];
    if (!allowed.includes(params.nextStatus)) {
      throw new Error(
        `INVALID_TRANSITION:${order.status}:${params.nextStatus}`
      );
    }

    if (order.status === "PENDING" && params.nextStatus === "CANCELLED") {
      await releaseOrderStockOnce(
        tx,
        order.id,
        ["PENDING"],
        "CANCELLED",
        "ADMIN_CANCELLED_PENDING_ORDER",
        { adminUserId: params.adminUserId }
      );
      return tx.order.findUniqueOrThrow({ where: { id: order.id } });
    }

    if (order.status === "PAID" && params.nextStatus === "PROCESSING") {
      const accepted = await tx.payment.findFirst({
        where: { orderId: order.id, isAcceptedCapture: true },
        select: { id: true },
      });
      if (!accepted) {
        throw new Error("NO_ACCEPTED_CAPTURE");
      }
    }

    if (order.status === "PROCESSING" && params.nextStatus === "SHIPPED") {
      if (order.shippedAt === null && order.stockReleasedAt === null) {
        for (const item of order.items) {
          const dec = await tx.$queryRaw<Array<{ id: string }>>`
            UPDATE "Watch"
            SET "physicalStock" = "physicalStock" - ${item.quantity},
                "reservedStock" = "reservedStock" - ${item.quantity},
                "updatedAt" = NOW()
            WHERE "id" = ${item.watchId}
              AND "physicalStock" >= ${item.quantity}
              AND "reservedStock" >= ${item.quantity}
            RETURNING "id"
          `;
          if (dec.length === 0) {
            throw new Error(`INSUFFICIENT_RESERVED_STOCK:${item.watchNameSnapshot}`);
          }
        }
      }
    }

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: params.nextStatus,
        ...(params.nextStatus === "SHIPPED" && !order.shippedAt
          ? { shippedAt: new Date() }
          : {}),
        ...(params.courierName !== undefined
          ? { courierName: params.courierName }
          : {}),
        ...(params.trackingNumber !== undefined
          ? { trackingNumber: params.trackingNumber }
          : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.adminUserId,
        action: "ORDER_STATUS_UPDATED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          fromStatus: order.status,
          toStatus: params.nextStatus,
          courierName: params.courierName ?? null,
          trackingNumber: params.trackingNumber ?? null,
        },
      },
    });

    return updated;
  });
}

/**
 * Authorized physical return & inspection restock for SHIPPED / DELIVERED / post-ship REFUNDED orders.
 */
export async function restockReturnedOrder(params: {
  orderId: string;
  adminUserId: string;
  notes?: string;
}) {
  return withTxRetry(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${params.orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { items: { orderBy: { watchId: "asc" } } },
    });

    if (!order) {
      throw new Error("ORDER_NOT_FOUND");
    }

    if (order.shippedAt === null) {
      throw new Error("ORDER_NOT_SHIPPED");
    }

    if (order.returnRestockedAt !== null) {
      throw new Error("ALREADY_RESTOCKED");
    }

    const claimed = await tx.order.updateMany({
      where: {
        id: order.id,
        shippedAt: { not: null },
        returnRestockedAt: null,
      },
      data: {
        returnRestockedAt: new Date(),
        ...(params.notes ? { notes: params.notes } : {}),
      },
    });

    if (claimed.count === 0) {
      throw new Error("ALREADY_RESTOCKED");
    }

    for (const item of order.items) {
      await tx.$executeRaw`
        UPDATE "Watch"
        SET "physicalStock" = "physicalStock" + ${item.quantity},
            "updatedAt" = NOW()
        WHERE "id" = ${item.watchId}
      `;
    }

    await tx.auditLog.create({
      data: {
        actorId: params.adminUserId,
        action: "RETURN_INSPECTED_RESTOCKED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          notes: params.notes || null,
          itemCount: order.items.length,
        },
      },
    });

    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });
}

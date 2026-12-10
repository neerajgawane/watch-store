import crypto from "crypto";
import { OutboxJob } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRazorpayClient, withRazorpayTimeout } from "@/lib/razorpay";
import {
  sendOpsAlertNotification,
  sendOrderPaidNotifications,
} from "@/lib/notifications";
import { processRazorpayRefundWebhook } from "@/lib/paymentSettlement";

export interface RazorpayRefundAdapter {
  fetchMultipleRefund(
    paymentId: string
  ): Promise<{ items?: Array<Record<string, unknown>> }>;
  createRefund(
    paymentId: string,
    params: { amount: number; notes: Record<string, string> }
  ): Promise<Record<string, unknown>>;
  fetchRefund(refundId: string): Promise<Record<string, unknown>>;
}

function getDefaultRazorpayRefundAdapter(): RazorpayRefundAdapter {
  const rzp = getRazorpayClient();
  return {
    fetchMultipleRefund: (paymentId) =>
      withRazorpayTimeout(
        rzp.payments.fetchMultipleRefund(paymentId, {}) as unknown as Promise<{
          items?: Array<Record<string, unknown>>;
        }>,
        10_000,
        "fetchMultipleRefund"
      ),
    createRefund: (paymentId, params) =>
      withRazorpayTimeout(
        rzp.payments.refund(paymentId, params) as unknown as Promise<
          Record<string, unknown>
        >,
        10_000,
        "payments.refund"
      ),
    fetchRefund: (refundId) =>
      withRazorpayTimeout(
        rzp.refunds.fetch(refundId) as unknown as Promise<Record<string, unknown>>,
        10_000,
        "refunds.fetch"
      ),
  };
}

export async function claimOutboxJobsBatch(
  workerId: string,
  limit = 10,
  leaseSeconds = 60
): Promise<OutboxJob[]> {
  return prisma.$queryRaw<OutboxJob[]>`
    UPDATE "OutboxJob"
    SET "status" = 'PROCESSING',
        "lockedBy" = ${workerId},
        "lockedUntil" = NOW() + (${leaseSeconds} * INTERVAL '1 second'),
        "updatedAt" = NOW()
    WHERE "id" IN (
      SELECT "id"
      FROM "OutboxJob"
      WHERE ("status" = 'PENDING' AND "nextRunAt" <= NOW())
         OR ("status" = 'PROCESSING' AND "lockedUntil" < NOW())
      ORDER BY "nextRunAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `;
}

async function markJobCompleted(jobId: string, workerId: string): Promise<boolean> {
  const res = await prisma.outboxJob.updateMany({
    where: { id: jobId, status: "PROCESSING", lockedBy: workerId },
    data: {
      status: "COMPLETED",
      lockedBy: null,
      lockedUntil: null,
      lastError: null,
    },
  });
  return res.count === 1;
}

async function reschedulePendingRefundJob(
  jobId: string,
  workerId: string,
  delaySeconds = 30
): Promise<boolean> {
  const res = await prisma.outboxJob.updateMany({
    where: { id: jobId, status: "PROCESSING", lockedBy: workerId },
    data: {
      status: "PENDING",
      nextRunAt: new Date(Date.now() + delaySeconds * 1000),
      lockedBy: null,
      lockedUntil: null,
      lastError: "Refund pending reconciliation on Razorpay",
    },
  });
  return res.count === 1;
}

async function markJobRetryOrDead(
  job: OutboxJob,
  workerId: string,
  errorMsg: string
): Promise<"retried" | "dead" | "lease_lost"> {
  const nextAttempts = job.attempts + 1;
  const isDead = nextAttempts >= job.maxAttempts;
  const backoffSec = Math.min(300, 15 * Math.pow(2, Math.max(0, nextAttempts - 1)));

  const res = await prisma.outboxJob.updateMany({
    where: { id: job.id, status: "PROCESSING", lockedBy: workerId },
    data: {
      status: isDead ? "DEAD" : "PENDING",
      attempts: nextAttempts,
      nextRunAt: isDead
        ? job.nextRunAt
        : new Date(Date.now() + backoffSec * 1000),
      lockedBy: null,
      lockedUntil: null,
      lastError: errorMsg.slice(0, 500),
    },
  });

  if (res.count === 0) {
    return "lease_lost";
  }

  if (isDead && job.type !== "OPS_ALERT") {
    await prisma.outboxJob.createMany({
      data: [
        {
          type: "OPS_ALERT",
          idempotencyKey: `dead_job_alert:${job.id}`,
          orderId: job.orderId,
          payload: {
            deadJobId: job.id,
            deadJobType: job.type,
            orderId: job.orderId,
            lastError: errorMsg.slice(0, 500),
          },
        },
      ],
      skipDuplicates: true,
    });
  }

  return isDead ? "dead" : "retried";
}

async function executeRefundJob(
  job: OutboxJob,
  adapter: RazorpayRefundAdapter
): Promise<"completed" | "pending_reconcile"> {
  const payload = job.payload as {
    orderId: string;
    orderNumber?: string;
    paymentId: string;
    razorpayPaymentId: string;
    amountPaise: number;
    reason?: string;
  };

  const idempotencyKey = job.idempotencyKey;
  const localRefund = await prisma.refund.findUnique({
    where: { idempotencyKey },
  });

  if (localRefund?.status === "PROCESSED") {
    return "completed";
  }

  // 1. Reconcile against Razorpay BEFORE creating a new refund (handles prior timeouts)
  const existingList = await adapter.fetchMultipleRefund(payload.razorpayPaymentId);
  const items = Array.isArray(existingList?.items) ? existingList.items : [];
  let matched = items.find((r) => {
    const rId = String(r.id || "");
    const notes = r.notes as Record<string, unknown> | undefined;
    return (
      (localRefund?.razorpayRefundId && rId === localRefund.razorpayRefundId) ||
      notes?.refundIdempotencyKey === idempotencyKey
    );
  });

  // 2. If not found on Razorpay yet, create it outside any DB transaction
  if (!matched) {
    const created = await adapter.createRefund(payload.razorpayPaymentId, {
      amount: payload.amountPaise,
      notes: {
        refundIdempotencyKey: idempotencyKey,
        orderId: payload.orderId,
        reason: payload.reason || "Order refund",
      },
    });

    const createdId = String(created.id || "");
    if (!createdId) {
      throw new Error("Razorpay refund creation returned no refund ID");
    }

    // Persist razorpayRefundId as PENDING (never mark PROCESSED solely from create)
    await prisma.refund.updateMany({
      where: { idempotencyKey, status: { in: ["REQUESTED", "PENDING"] } },
      data: {
        razorpayRefundId: createdId,
        status: "PENDING",
      },
    });

    // 3. Reconcile actual refund status via Razorpay fetch before updating final state
    matched = await adapter.fetchRefund(createdId);
  }

  const rzpRefundId = String(matched.id || "");
  const rzpStatus = String(matched.status || "pending").toLowerCase();
  const rzpAmount = Number(matched.amount || payload.amountPaise);

  if (rzpStatus === "processed") {
    await processRazorpayRefundWebhook({
      razorpayRefundId: rzpRefundId,
      razorpayPaymentId: payload.razorpayPaymentId,
      amountPaise: rzpAmount,
      refundStatus: "processed",
      idempotencyKeyHint: idempotencyKey,
    });
    return "completed";
  }

  if (rzpStatus === "failed") {
    await prisma.refund.updateMany({
      where: { idempotencyKey, status: { not: "PROCESSED" } },
      data: { razorpayRefundId: rzpRefundId, status: "FAILED" },
    });
    throw new Error(`Razorpay refund ${rzpRefundId} failed`);
  }

  // Still pending on Razorpay
  await prisma.refund.updateMany({
    where: { idempotencyKey, status: "REQUESTED" },
    data: { razorpayRefundId: rzpRefundId, status: "PENDING" },
  });
  return "pending_reconcile";
}

export interface OutboxBatchResult {
  workerId: string;
  claimed: number;
  completed: number;
  retried: number;
  dead: number;
  leaseLost: number;
}

export async function processOutboxJobsBatch(
  limit = 10,
  options?: {
    workerId?: string;
    leaseSeconds?: number;
    razorpayAdapter?: RazorpayRefundAdapter;
  }
): Promise<OutboxBatchResult> {
  const workerId =
    options?.workerId || `worker_${process.pid}_${crypto.randomUUID().slice(0, 8)}`;
  const leaseSeconds = options?.leaseSeconds ?? 60;

  const jobs = await claimOutboxJobsBatch(workerId, limit, leaseSeconds);

  let completed = 0;
  let retried = 0;
  let dead = 0;
  let leaseLost = 0;

  for (const job of jobs) {
    try {
      if (job.type === "AUTO_REFUND" || job.type === "ADMIN_REFUND") {
        const adapter = options?.razorpayAdapter || getDefaultRazorpayRefundAdapter();
        const outcome = await executeRefundJob(job, adapter);
        if (outcome === "completed") {
          const ok = await markJobCompleted(job.id, workerId);
          if (ok) completed++;
          else leaseLost++;
        } else {
          const ok = await reschedulePendingRefundJob(job.id, workerId, 30);
          if (ok) retried++;
          else leaseLost++;
        }
      } else if (job.type === "PAID_NOTIFICATION") {
        const payload = job.payload as { orderId: string };
        await sendOrderPaidNotifications(payload.orderId);
        const ok = await markJobCompleted(job.id, workerId);
        if (ok) completed++;
        else leaseLost++;
      } else if (job.type === "OPS_ALERT") {
        const payload = job.payload as Record<string, unknown>;
        await sendOpsAlertNotification(`Outbox Alert (${job.idempotencyKey})`, payload);
        const ok = await markJobCompleted(job.id, workerId);
        if (ok) completed++;
        else leaseLost++;
      } else {
        const res = await markJobRetryOrDead(
          job,
          workerId,
          `Unknown job type: ${job.type}`
        );
        if (res === "dead") dead++;
        else if (res === "retried") retried++;
        else leaseLost++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Outbox execution failed";
      const res = await markJobRetryOrDead(job, workerId, msg);
      if (res === "dead") dead++;
      else if (res === "retried") retried++;
      else leaseLost++;
    }
  }

  return {
    workerId,
    claimed: jobs.length,
    completed,
    retried,
    dead,
    leaseLost,
  };
}

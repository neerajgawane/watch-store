import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  releaseExpiredReservationsBatch,
  replayParkedWebhooksBatch,
} from "@/lib/paymentSettlement";
import { processOutboxJobsBatch } from "@/lib/outboxWorker";

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return false;
  }
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return false;

  const expectedBuf = Buffer.from(secret, "utf8");
  const actualBuf = Buffer.from(token, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

async function handleMaintenance(req: Request) {
  if (!process.env.CRON_SECRET) {
    console.error("CRON_SECRET is not configured.");
    return NextResponse.json(
      { error: "Cron secret not configured." },
      { status: 500 }
    );
  }

  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const expiredOrders = await releaseExpiredReservationsBatch(50);
    const parkedWebhooks = await replayParkedWebhooksBatch(25);
    const outbox = await processOutboxJobsBatch(15);

    return NextResponse.json({
      ok: true,
      expiredOrders,
      parkedWebhooks,
      outbox,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Cron maintenance error:", err);
    return NextResponse.json(
      { error: "Maintenance run failed." },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  return handleMaintenance(req);
}

export async function POST(req: Request) {
  return handleMaintenance(req);
}

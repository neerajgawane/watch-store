-- Stage 1: Inventory Model (physicalStock + reservedStock), Payment Claims, OutboxJob, and Legacy Backfill

-- 1. Watch: transition from single `stock` to `physicalStock` + `reservedStock`
ALTER TABLE "Watch"
  ADD COLUMN IF NOT EXISTS "physicalStock" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "reservedStock" INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Watch' AND column_name = 'stock'
  ) THEN
    UPDATE "Watch" SET "physicalStock" = GREATEST(0, "stock"), "reservedStock" = 0;
    ALTER TABLE "Watch" DROP CONSTRAINT IF EXISTS "Watch_stock_non_negative";
    ALTER TABLE "Watch" DROP COLUMN "stock";
  END IF;
END $$;

-- 2. Order: checkout idempotency, reservation/shipping/return lifecycle
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "checkoutKey" TEXT,
  ADD COLUMN IF NOT EXISTS "checkoutFingerprint" TEXT,
  ADD COLUMN IF NOT EXISTS "stockReservedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelRequestedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "shippedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "returnRestockedAt" TIMESTAMP(3);

ALTER TABLE "Order" DROP COLUMN IF EXISTS "paidNotifiedAt";
CREATE UNIQUE INDEX IF NOT EXISTS "Order_userId_checkoutKey_key" ON "Order"("userId", "checkoutKey");

-- 3. Payment: one accepted capture per order
ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "isAcceptedCapture" BOOLEAN NOT NULL DEFAULT false;

-- 4. Refund: durable pre-call request tracking
ALTER TABLE "Refund" ALTER COLUMN "razorpayRefundId" DROP NOT NULL;
ALTER TABLE "Refund"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "requestedBy" TEXT;

UPDATE "Refund" SET "idempotencyKey" = 'legacy_refund:' || "id" WHERE "idempotencyKey" IS NULL;
ALTER TABLE "Refund" ALTER COLUMN "idempotencyKey" SET NOT NULL;
ALTER TABLE "Refund" ALTER COLUMN "status" SET DEFAULT 'REQUESTED';
CREATE UNIQUE INDEX IF NOT EXISTS "Refund_idempotencyKey_key" ON "Refund"("idempotencyKey");

-- 5. WebhookEvent: PARKED and FAILED_PERMANENT support
ALTER TABLE "WebhookEvent"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PROCESSED',
  ADD COLUMN IF NOT EXISTS "payload" JSONB,
  ADD COLUMN IF NOT EXISTS "errorReason" TEXT,
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "WebhookEvent_status_processedAt_idx" ON "WebhookEvent"("status", "processedAt");

-- 6. OutboxJob: durable async refunds, notifications, and alerts with lease recovery
CREATE TABLE IF NOT EXISTS "OutboxJob" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "orderId" TEXT,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedUntil" TIMESTAMP(3),
  "lockedBy" TEXT,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OutboxJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OutboxJob_idempotencyKey_key" ON "OutboxJob"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "OutboxJob_status_nextRunAt_idx" ON "OutboxJob"("status", "nextRunAt");
CREATE INDEX IF NOT EXISTS "OutboxJob_status_lockedUntil_idx" ON "OutboxJob"("status", "lockedUntil");

-- 7. Legacy Data Backfill
-- 7a. Backfill Order.razorpayOrderId from earliest Payment row
UPDATE "Order" o
SET "razorpayOrderId" = sub."razorpayOrderId"
FROM (
  SELECT DISTINCT ON ("orderId") "orderId", "razorpayOrderId"
  FROM "Payment"
  ORDER BY "orderId", "createdAt" ASC
) sub
WHERE o."id" = sub."orderId"
  AND o."razorpayOrderId" IS NULL;

-- 7b. Backfill Payment.isAcceptedCapture = true for earliest captured/refunded payment per order
UPDATE "Payment" p
SET "isAcceptedCapture" = true
FROM (
  SELECT DISTINCT ON ("orderId") "id"
  FROM "Payment"
  WHERE "status" IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED')
  ORDER BY "orderId", "createdAt" ASC
) sub
WHERE p."id" = sub."id"
  AND NOT EXISTS (
    SELECT 1 FROM "Payment" p2
    WHERE p2."orderId" = p."orderId" AND p2."isAcceptedCapture" = true
  );

-- 7c. Convert legacy PENDING orders (never reserved stock) to EXPIRED
UPDATE "Order"
SET "status" = 'EXPIRED',
    "stockReservedAt" = NULL,
    "stockReleasedAt" = "createdAt"
WHERE "status" = 'PENDING'
  AND "reservedUntil" IS NULL;

-- 7d. Backfill legacy PAID / PROCESSING orders: hold reservedStock without changing availableStock
WITH legacy_reserved AS (
  SELECT oi."watchId", SUM(oi."quantity")::INTEGER AS qty
  FROM "OrderItem" oi
  JOIN "Order" o ON o."id" = oi."orderId"
  WHERE o."status" IN ('PAID', 'PROCESSING')
    AND o."stockReservedAt" IS NULL
  GROUP BY oi."watchId"
)
UPDATE "Watch" w
SET "physicalStock" = w."physicalStock" + lr.qty,
    "reservedStock" = w."reservedStock" + lr.qty
FROM legacy_reserved lr
WHERE w."id" = lr."watchId";

UPDATE "Order"
SET "stockReservedAt" = "createdAt"
WHERE "status" IN ('PAID', 'PROCESSING')
  AND "stockReservedAt" IS NULL;

-- 7e. Backfill legacy SHIPPED / DELIVERED orders
UPDATE "Order"
SET "stockReservedAt" = "createdAt",
    "shippedAt" = COALESCE("shippedAt", "updatedAt")
WHERE "status" IN ('SHIPPED', 'DELIVERED')
  AND "stockReservedAt" IS NULL;

-- 8. DB Integrity Constraints (added after backfill)
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_one_accepted_capture_per_order"
  ON "Payment"("orderId")
  WHERE "isAcceptedCapture" = true;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Watch_physical_non_negative') THEN
    ALTER TABLE "Watch" ADD CONSTRAINT "Watch_physical_non_negative" CHECK ("physicalStock" >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Watch_reserved_non_negative') THEN
    ALTER TABLE "Watch" ADD CONSTRAINT "Watch_reserved_non_negative" CHECK ("reservedStock" >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Watch_reserved_lte_physical') THEN
    ALTER TABLE "Watch" ADD CONSTRAINT "Watch_reserved_lte_physical" CHECK ("reservedStock" <= "physicalStock");
  END IF;
END $$;

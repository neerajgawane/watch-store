-- Module 1: Payment Settlement, Stock Reservation, Webhook Deduplication, and Refund Tracking

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'MANUAL_INTERVENTION';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_REFUNDED';

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "razorpayOrderId" TEXT,
  ADD COLUMN IF NOT EXISTS "reservedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "stockReleasedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paidNotifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Order_razorpayOrderId_key" ON "Order"("razorpayOrderId");
CREATE INDEX IF NOT EXISTS "Order_status_reservedUntil_idx" ON "Order"("status", "reservedUntil");

DROP INDEX IF EXISTS "Payment_razorpayOrderId_key";
CREATE INDEX IF NOT EXISTS "Payment_razorpayOrderId_idx" ON "Payment"("razorpayOrderId");

CREATE TABLE IF NOT EXISTS "Refund" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "razorpayRefundId" TEXT NOT NULL,
  "amountPaise" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'processed',
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Refund_razorpayRefundId_key" ON "Refund"("razorpayRefundId");
CREATE INDEX IF NOT EXISTS "Refund_paymentId_status_idx" ON "Refund"("paymentId", "status");
CREATE INDEX IF NOT EXISTS "Refund_orderId_idx" ON "Refund"("orderId");

ALTER TABLE "Refund"
  ADD CONSTRAINT "Refund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "WebhookEvent" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "razorpayOrderId" TEXT,
  "razorpayPaymentId" TEXT,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WebhookEvent_eventId_key" ON "WebhookEvent"("eventId");
CREATE INDEX IF NOT EXISTS "WebhookEvent_razorpayOrderId_idx" ON "WebhookEvent"("razorpayOrderId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Watch_stock_non_negative'
  ) THEN
    ALTER TABLE "Watch" ADD CONSTRAINT "Watch_stock_non_negative" CHECK ("stock" >= 0);
  END IF;
END $$;

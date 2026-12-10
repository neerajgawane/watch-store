# Module 1 Final Plan: Payment Settlement, Inventory & Outbox Architecture

## 1. Mandatory Corrections Incorporated
1. **Duplicate Payment Refund Isolation**: Only a refund of the accepted capture (`isAcceptedCapture = true`) drives normal order refund transitions and pre-shipment restocking. Refunding a non-accepted duplicate payment (`pay_2`) leaves the order status and inventory untouched. Exception: `MANUAL_INTERVENTION` orders with no accepted capture can be resolved to `REFUNDED` by refund.
2. **Legacy Migration & Backfill**:
   - Backfill legacy captured payments with `isAcceptedCapture = true` (earliest capture per order).
   - Convert legacy `PENDING` orders (`reservedUntil IS NULL`) to `EXPIRED` with `stockReservedAt = NULL`, `stockReleasedAt = createdAt`.
   - Backfill `Order.razorpayOrderId` from matching `Payment` rows.
   - Leave legacy `CANCELLED` and `REFUNDED` paid orders' stock untouched and emit a reconciliation report.
   - Cutover assumes a brief maintenance window so old and new app versions cannot modify inventory simultaneously.
3. **Refund Initiation Concurrency**: Every refund request (auto or admin) locks `Order` → `Payment` (`FOR UPDATE`), sums `Refund` rows in `REQUESTED`, `PENDING`, and `PROCESSED` states, enforces `sum + requestedAmount <= payment.amountPaise`, and uses a client/caller-supplied `idempotencyKey`.
4. **Concurrency & Recovery Corrections**:
   - Atomic SQL `("physicalStock" - "reservedStock") >= qty` checks (no read-then-write).
   - Clear `stockReleasedAt = NULL` when successfully re-reserving an `EXPIRED` order.
   - Global lock order: `Order` → `Payment` → `Watch` (sorted by `watchId` asc).
   - `create-order` does not run inline expiry sweeps (handled by `/api/cron/maintenance`).
   - Outbox result updates verify `lockedBy` and lease ownership (`lockedUntil`).
   - `PARKED` webhook events are claimed atomically and replayed by cron.
   - Admin inventory updates use atomic delta or `newPhysical >= reservedStock` inside a transaction.
   - No `P2002` swallowing inside PostgreSQL transactions: use `createMany({ skipDuplicates: true })` (`ON CONFLICT DO NOTHING`) for `WebhookEvent` and `OutboxJob`; retry only `P2034` conflicts.

## 2. Remaining Decisions & Residual Risks
- **Cron Host & Frequency**: `vercel.json` cron targeting `/api/cron/maintenance` (authenticated with `CRON_SECRET`) on Pro, or external cron (GitHub Actions / cron-job.org) every 1–5 minutes on Vercel Hobby.
- **Verified-Account Enforcement**: Residual risk recorded — email/password registration does not yet enforce email verification before login (Google OAuth enforces `verified_email === true`); scoped as a future Auth requirement.
- **Late Payments for Deactivated Watches**: Atomic re-reservation requires `"isActive" = true`; if a watch was deactivated, late capture fails re-reservation, moves the order to `MANUAL_INTERVENTION`, and enqueues an `AUTO_REFUND` outbox job.

## 3. Staged Rollout
1. **Stage 1**: Migration, legacy backfill, `physicalStock`/`reservedStock` inventory model, and atomic payment/order claims.
2. **Stage 2**: Scheduled expiry worker & `PARKED` webhook replay (`/api/cron/maintenance`).
3. **Stage 3**: Durable `Refund` + `OutboxJob` processing, lease recovery, and Admin refund/return endpoints.
4. **Stage 4**: Checkout `checkoutKey` + `checkoutFingerprint` idempotency, rate limits, and Admin operational UI.
5. **Stage 5**: Deterministic two-session PostgreSQL concurrency tests.

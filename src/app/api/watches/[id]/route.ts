import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const watch = await prisma.watch.findFirst({
      where: { OR: [{ id }, { slug: id }] },
    });
    if (!watch) {
      return NextResponse.json({ error: "Watch not found" }, { status: 404 });
    }
    return NextResponse.json({ watch });
  } catch (err) {
    console.error("GET /api/watches/[id] error:", err);
    return NextResponse.json({ error: "Failed to fetch watch" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.watch.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Watch not found" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData.name = String(body.name).trim();
    if (body.description !== undefined) updateData.description = String(body.description).trim();
    if (body.priceRupees !== undefined) {
      const priceRupees = Number(body.priceRupees);
      if (!Number.isFinite(priceRupees) || priceRupees <= 0) {
        return NextResponse.json({ error: "Invalid price" }, { status: 400 });
      }
      updateData.pricePaise = Math.round(priceRupees * 100);
    }
    if (body.stock !== undefined) {
      updateData.stock = Math.max(0, Math.floor(Number(body.stock)));
    }
    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);
    if (body.isFeatured !== undefined) updateData.isFeatured = Boolean(body.isFeatured);
    if (body.movement !== undefined) updateData.movement = String(body.movement).trim();
    if (body.collection !== undefined) updateData.collection = String(body.collection).trim();
    if (Array.isArray(body.images)) {
      updateData.images = body.images.map((u: unknown) => String(u).trim()).filter(Boolean);
    }

    const updated = await prisma.watch.update({
      where: { id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "WATCH_UPDATED",
        entityType: "Watch",
        entityId: id,
        metadata: {
          previousPricePaise: existing.pricePaise,
          newPricePaise: updated.pricePaise,
          previousStock: existing.stock,
          newStock: updated.stock,
        },
      },
    });

    return NextResponse.json({ watch: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("PATCH /api/watches/[id] error:", err);
    return NextResponse.json({ error: "Failed to update watch" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;

    const orderCount = await prisma.orderItem.count({ where: { watchId: id } });
    if (orderCount > 0) {
      // Never hard-delete watches referenced by historical orders
      const archived = await prisma.watch.update({
        where: { id },
        data: { isActive: false },
      });
      await prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "WATCH_ARCHIVED",
          entityType: "Watch",
          entityId: id,
        },
      });
      return NextResponse.json({ watch: archived, archived: true });
    }

    await prisma.watch.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "WATCH_DELETED",
        entityType: "Watch",
        entityId: id,
      },
    });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("DELETE /api/watches/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete watch" }, { status: 500 });
  }
}

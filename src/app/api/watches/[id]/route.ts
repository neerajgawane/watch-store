import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, requireAdmin } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionUser();
    const isAdmin = session?.role === "ADMIN";

    const watch = await prisma.watch.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
        ...(isAdmin ? {} : { isActive: true }),
      },
    });
    if (!watch) {
      return NextResponse.json({ error: "Watch not found" }, { status: 404 });
    }
    return NextResponse.json({
      watch: {
        ...watch,
        stock: Math.max(0, watch.physicalStock - watch.reservedStock),
      },
    });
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

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json({ error: "Watch name cannot be empty." }, { status: 400 });
      }
      updateData.name = name;
    }

    if (body.brand !== undefined) {
      const brand = String(body.brand).trim();
      if (!brand) {
        return NextResponse.json({ error: "Brand cannot be empty." }, { status: 400 });
      }
      updateData.brand = brand;
    }

    if (body.description !== undefined) {
      const description = String(body.description).trim();
      if (!description) {
        return NextResponse.json({ error: "Description cannot be empty." }, { status: 400 });
      }
      updateData.description = description;
    }

    if (body.priceRupees !== undefined) {
      const priceRupees = Number(body.priceRupees);
      if (!Number.isFinite(priceRupees) || priceRupees <= 0) {
        return NextResponse.json({ error: "Price must be a positive number." }, { status: 400 });
      }
      updateData.pricePaise = Math.round(priceRupees * 100);
    }

    const requestedPhysical =
      body.physicalStock !== undefined ? Number(body.physicalStock) : undefined;
    const requestedAvailable =
      body.stock !== undefined ? Number(body.stock) : undefined;
    const requestedDelta =
      body.stockDelta !== undefined ? Number(body.stockDelta) : undefined;

    if (requestedPhysical !== undefined) {
      if (!Number.isFinite(requestedPhysical) || requestedPhysical < 0 || !Number.isInteger(requestedPhysical)) {
        return NextResponse.json({ error: "Physical stock must be a non-negative integer." }, { status: 400 });
      }
    }
    if (requestedAvailable !== undefined) {
      if (!Number.isFinite(requestedAvailable) || requestedAvailable < 0 || !Number.isInteger(requestedAvailable)) {
        return NextResponse.json({ error: "Available stock must be a non-negative integer." }, { status: 400 });
      }
    }
    if (requestedDelta !== undefined) {
      if (!Number.isFinite(requestedDelta) || !Number.isInteger(requestedDelta)) {
        return NextResponse.json({ error: "Stock delta must be an integer." }, { status: 400 });
      }
    }

    if (body.dialSizeMm !== undefined) {
      const dialSizeMm = Number(body.dialSizeMm);
      if (!Number.isFinite(dialSizeMm) || dialSizeMm <= 0) {
        return NextResponse.json({ error: "Dial size must be a positive number." }, { status: 400 });
      }
      updateData.dialSizeMm = Math.round(dialSizeMm);
    }

    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);
    if (body.isFeatured !== undefined) updateData.isFeatured = Boolean(body.isFeatured);
    if (body.movement !== undefined) updateData.movement = String(body.movement).trim();
    if (body.collection !== undefined) updateData.collection = String(body.collection).trim();
    if (body.caseMaterial !== undefined) updateData.caseMaterial = String(body.caseMaterial).trim();
    if (body.strapType !== undefined) updateData.strapType = String(body.strapType).trim();
    if (body.waterResist !== undefined) updateData.waterResist = String(body.waterResist).trim();
    if (body.referenceNo !== undefined) {
      updateData.referenceNo = body.referenceNo ? String(body.referenceNo).trim() : null;
    }

    if (body.displayOrder !== undefined) {
      const displayOrder = Number(body.displayOrder);
      if (!Number.isFinite(displayOrder)) {
        return NextResponse.json({ error: "Invalid displayOrder." }, { status: 400 });
      }
      updateData.displayOrder = Math.round(displayOrder);
    }

    if (Array.isArray(body.images)) {
      const cleaned = body.images.map((u: unknown) => String(u).trim()).filter(Boolean);
      if (cleaned.length === 0) {
        return NextResponse.json({ error: "At least one image URL is required." }, { status: 400 });
      }
      updateData.images = cleaned;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Watch" WHERE id = ${id} FOR UPDATE`;
      const locked = await tx.watch.findUnique({ where: { id } });
      if (!locked) throw new Error("NOT_FOUND");

      if (requestedPhysical !== undefined) {
        if (requestedPhysical < locked.reservedStock) {
          throw new Error(`RESERVED_CONFLICT:${locked.reservedStock}`);
        }
        updateData.physicalStock = requestedPhysical;
      } else if (requestedDelta !== undefined) {
        const nextPhysical = locked.physicalStock + requestedDelta;
        if (nextPhysical < locked.reservedStock) {
          throw new Error(`RESERVED_CONFLICT:${locked.reservedStock}`);
        }
        updateData.physicalStock = nextPhysical;
      } else if (requestedAvailable !== undefined) {
        updateData.physicalStock = requestedAvailable + locked.reservedStock;
      }

      const row = await tx.watch.update({
        where: { id },
        data: updateData,
      });

      await tx.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "WATCH_UPDATED",
          entityType: "Watch",
          entityId: id,
          metadata: {
            previousPricePaise: locked.pricePaise,
            newPricePaise: row.pricePaise,
            previousPhysicalStock: locked.physicalStock,
            newPhysicalStock: row.physicalStock,
            reservedStock: row.reservedStock,
          },
        },
      });

      return row;
    });

    return NextResponse.json({
      watch: {
        ...updated,
        stock: Math.max(0, updated.physicalStock - updated.reservedStock),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (msg === "NOT_FOUND") return NextResponse.json({ error: "Watch not found" }, { status: 404 });
    if (msg.startsWith("RESERVED_CONFLICT:")) {
      const reserved = msg.split(":")[1];
      return NextResponse.json(
        { error: `Physical stock cannot be less than ${reserved} currently reserved units.` },
        { status: 409 }
      );
    }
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

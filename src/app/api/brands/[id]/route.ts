import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.brand.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const nextName = String(body.name).trim();
      const nextSlug = slugify(nextName);
      if (!nextName || !nextSlug) {
        return NextResponse.json({ error: "Brand name cannot be empty." }, { status: 400 });
      }
      updateData.name = nextName;
      updateData.slug = nextSlug;
    }
    if (body.coverImage !== undefined) {
      updateData.coverImage = body.coverImage ? String(body.coverImage).trim() : null;
    }
    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);
    if (body.displayOrder !== undefined) {
      const order = Number(body.displayOrder);
      if (!Number.isFinite(order)) {
        return NextResponse.json({ error: "Invalid displayOrder." }, { status: 400 });
      }
      updateData.displayOrder = Math.round(order);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const brand = await tx.brand.update({
        where: { id },
        data: updateData,
      });

      if (updateData.name && updateData.name !== existing.name) {
        await tx.watch.updateMany({
          where: { brand: existing.name },
          data: { brand: String(updateData.name) },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "BRAND_UPDATED",
          entityType: "Brand",
          entityId: id,
          metadata: { name: brand.name },
        },
      });

      return brand;
    });

    return NextResponse.json({ brand: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "A brand with this name already exists." },
        { status: 409 }
      );
    }
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("PATCH /api/brands/[id] error:", err);
    return NextResponse.json({ error: "Failed to update brand." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;

    const brand = await prisma.brand.findUnique({ where: { id } });
    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    const watchCount = await prisma.watch.count({ where: { brand: brand.name } });
    if (watchCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${brand.name}" because ${watchCount} watch(es) use it. Reassign or delete those watches first.`,
        },
        { status: 409 }
      );
    }

    await prisma.brand.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "BRAND_DELETED",
        entityType: "Brand",
        entityId: id,
      },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("DELETE /api/brands/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete brand." }, { status: 500 });
  }
}

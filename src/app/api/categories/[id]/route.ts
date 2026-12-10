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

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const nextName = String(body.name).trim();
      const nextSlug = slugify(nextName);
      if (!nextName || !nextSlug) {
        return NextResponse.json({ error: "Category name cannot be empty." }, { status: 400 });
      }
      updateData.name = nextName;
      updateData.slug = nextSlug;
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
      const cat = await tx.category.update({
        where: { id },
        data: updateData,
      });

      if (updateData.name && updateData.name !== existing.name) {
        await tx.watch.updateMany({
          where: { collection: existing.name },
          data: { collection: String(updateData.name) },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "CATEGORY_UPDATED",
          entityType: "Category",
          entityId: id,
          metadata: { name: cat.name },
        },
      });

      return cat;
    });

    return NextResponse.json({ category: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "A category with this name already exists." },
        { status: 409 }
      );
    }
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("PATCH /api/categories/[id] error:", err);
    return NextResponse.json({ error: "Failed to update category." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;

    const category = await prisma.category.findUnique({ where: { id } });
    if (!category) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const watchCount = await prisma.watch.count({ where: { collection: category.name } });
    if (watchCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${category.name}" because ${watchCount} watch(es) are in it. Reassign those watches first.`,
        },
        { status: 409 }
      );
    }

    await prisma.category.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "CATEGORY_DELETED",
        entityType: "Category",
        entityId: id,
      },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("DELETE /api/categories/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete category." }, { status: 500 });
  }
}

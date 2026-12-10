import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const includeInactive = searchParams.get("all") === "true";

    let showAll = false;
    if (includeInactive) {
      try {
        await requireAdmin();
        showAll = true;
      } catch {
        showAll = false;
      }
    }

    const categories = await prisma.category.findMany({
      where: showAll ? {} : { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({ categories });
  } catch (err) {
    console.error("GET /api/categories error:", err);
    return NextResponse.json({ error: "Failed to load categories." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();

    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }

    const slug = slugify(name);
    const existing = await prisma.category.findFirst({
      where: { OR: [{ slug }, { name: { equals: name, mode: "insensitive" } }] },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Category "${existing.name}" already exists.` },
        { status: 409 }
      );
    }

    const maxOrder = await prisma.category.aggregate({ _max: { displayOrder: true } });
    const nextOrder = (maxOrder._max.displayOrder ?? 0) + 1;

    const category = await prisma.category.create({
      data: {
        name,
        slug,
        displayOrder: nextOrder,
        isActive: body.isActive !== false,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "CATEGORY_CREATED",
        entityType: "Category",
        entityId: category.id,
        metadata: { name: category.name },
      },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("POST /api/categories error:", err);
    return NextResponse.json({ error: "Failed to create category." }, { status: 500 });
  }
}

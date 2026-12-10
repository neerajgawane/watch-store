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

    const brands = await prisma.brand.findMany({
      where: showAll ? {} : { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({ brands });
  } catch (err) {
    console.error("GET /api/brands error:", err);
    return NextResponse.json({ error: "Failed to load brands." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();

    const name = String(body.name || "").trim();
    const coverImage = body.coverImage ? String(body.coverImage).trim() : null;

    if (!name) {
      return NextResponse.json({ error: "Brand name is required." }, { status: 400 });
    }

    const slug = slugify(name);
    const existing = await prisma.brand.findFirst({
      where: { OR: [{ slug }, { name: { equals: name, mode: "insensitive" } }] },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Brand "${existing.name}" already exists.` },
        { status: 409 }
      );
    }

    const maxOrder = await prisma.brand.aggregate({ _max: { displayOrder: true } });
    const nextOrder = (maxOrder._max.displayOrder ?? 0) + 1;

    const brand = await prisma.brand.create({
      data: {
        name,
        slug,
        coverImage: coverImage || "/watches/steel-blue.jpg",
        displayOrder: nextOrder,
        isActive: body.isActive !== false,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "BRAND_CREATED",
        entityType: "Brand",
        entityId: brand.id,
        metadata: { name: brand.name },
      },
    });

    return NextResponse.json({ brand }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("POST /api/brands error:", err);
    return NextResponse.json({ error: "Failed to create brand." }, { status: 500 });
  }
}

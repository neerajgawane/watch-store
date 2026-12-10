import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { WatchDetailClient } from "@/components/WatchDetailClient";
import { MOCK_WATCHES } from "@/lib/mockWatches";
import { formatINR } from "@/lib/format";

export const dynamic = "force-dynamic";

const findWatch = cache(async (slug: string) => {
  try {
    const dbWatch = await prisma.watch.findFirst({
      where: { OR: [{ slug }, { id: slug }], isActive: true },
    });
    if (dbWatch) {
      return {
        ...dbWatch,
        stock: Math.max(0, dbWatch.physicalStock - dbWatch.reservedStock),
      };
    }
  } catch {
    // Fallback to mock only in non-production
  }
  if (process.env.NODE_ENV !== "production") {
    return MOCK_WATCHES.find((w) => w.slug === slug || w.id === slug) || null;
  }
  return null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const watch = await findWatch(slug);
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "RS WATCHES";

  if (!watch) {
    return { title: `Timepiece Not Found — ${storeName}` };
  }

  const price = formatINR(watch.pricePaise);
  const title = `${watch.name} — ${price} | ${storeName}`;
  const description = `${watch.movement} · ${watch.dialSizeMm}mm · ${watch.caseMaterial}. ${watch.description}`;
  const image = watch.images[0];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: image ? [{ url: image, alt: watch.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : [],
    },
  };
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const watch = await findWatch(slug);

  if (!watch) {
    notFound();
  }

  return <WatchDetailClient watch={watch} />;
}

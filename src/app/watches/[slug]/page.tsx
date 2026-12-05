import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { WatchDetailClient } from "@/components/WatchDetailClient";
import { MOCK_WATCHES } from "@/lib/mockWatches";

export const dynamic = "force-dynamic";

export default async function WatchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let watch = null;
  try {
    watch = await prisma.watch.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
        isActive: true,
      },
    });
  } catch {
    watch = MOCK_WATCHES.find((w) => w.slug === slug || w.id === slug) || null;
  }

  if (!watch) {
    watch = MOCK_WATCHES.find((w) => w.slug === slug || w.id === slug) || null;
  }

  if (!watch) {
    notFound();
  }

  return <WatchDetailClient watch={watch} />;
}

"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-lg mx-auto px-5 py-28 text-center space-y-5">
      <p className="text-[11px] uppercase tracking-[0.26em] text-[#6E6A67]">
        Something Went Wrong
      </p>
      <h1 className="font-serif-editorial text-3xl text-[#19110B]">
        Unable to Load Page
      </h1>
      <p className="text-sm text-[#6E6A67]">
        Please try again or return to the main collection.
      </p>
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={reset}
          className="px-6 py-3 rounded-full bg-[#19110B] text-white text-xs uppercase tracking-[0.16em] cursor-pointer"
        >
          Try Again
        </button>
        <Link
          href="/"
          className="px-6 py-3 rounded-full border border-[#19110B] text-xs uppercase tracking-[0.16em]"
        >
          Home
        </Link>
      </div>
    </div>
  );
}

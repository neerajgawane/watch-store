import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-lg mx-auto px-5 py-28 text-center space-y-5">
      <p className="text-[11px] uppercase tracking-[0.26em] text-[#6E6A67]">404</p>
      <h1 className="font-serif-editorial text-4xl text-[#19110B]">
        Page Not Found
      </h1>
      <p className="text-sm text-[#6E6A67]">
        The timepiece or page you are looking for is no longer available.
      </p>
      <Link
        href="/"
        className="inline-block px-8 py-3.5 rounded-full bg-[#19110B] text-white text-xs uppercase tracking-[0.18em]"
      >
        Back to Store
      </Link>
    </div>
  );
}

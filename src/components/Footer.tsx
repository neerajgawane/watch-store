import Link from "next/link";
import { MapPin, Phone, Mail } from "lucide-react";

export function Footer({ storeName }: { storeName: string }) {
  const supportEmail =
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@chronoatelier.in";
  const supportPhone =
    process.env.NEXT_PUBLIC_SUPPORT_PHONE || "+91 98765 43210";
  const shopAddress =
    process.env.NEXT_PUBLIC_SHOP_ADDRESS || "14, Linking Road, Bandra West, Mumbai 400050";
  const instagramHandle =
    process.env.NEXT_PUBLIC_INSTAGRAM_HANDLE || "@chronoatelier.in";
  const instagramUrl = `https://instagram.com/${instagramHandle.replace(/^@/, "")}`;

  return (
    <footer className="border-t border-[#E8E6E3] bg-white mt-20">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 grid grid-cols-1 md:grid-cols-3 gap-10 text-xs">
        <div>
          <p className="uppercase tracking-[0.24em] font-medium text-sm mb-3">
            {storeName}
          </p>
          <p className="text-[#6E6A67] leading-relaxed max-w-xs">
            Curated fine timepieces with authenticated provenance, insured
            domestic delivery, and dedicated boutique care.
          </p>
        </div>

        <div className="space-y-3">
          <p className="uppercase tracking-[0.18em] font-medium mb-3">
            Boutique &amp; Contact
          </p>
          <p className="text-[#6E6A67] flex items-start gap-2 leading-relaxed">
            <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#19110B]" />
            <span>{shopAddress}</span>
          </p>
          <p className="text-[#6E6A67] flex items-center gap-2">
            <Phone className="w-3.5 h-3.5 shrink-0 text-[#19110B]" />
            <a
              href={`tel:${supportPhone.replace(/\s+/g, "")}`}
              className="hover:text-[#19110B] transition-colors"
            >
              {supportPhone}
            </a>
          </p>
          <p className="text-[#6E6A67] flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 shrink-0 text-[#19110B]" />
            <a
              href={`mailto:${supportEmail}`}
              className="hover:text-[#19110B] transition-colors"
            >
              {supportEmail}
            </a>
          </p>
          <p className="text-[#6E6A67] flex items-center gap-2">
            <svg
              className="w-3.5 h-3.5 shrink-0 text-[#19110B]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
            </svg>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#19110B] transition-colors"
            >
              {instagramHandle}
            </a>
          </p>
        </div>

        <div className="space-y-2">
          <p className="uppercase tracking-[0.18em] font-medium mb-3">
            Legal &amp; Policies
          </p>
          <ul className="space-y-2 text-[#6E6A67]">
            <li>
              <Link href="/policies/shipping-refund" className="hover:text-[#19110B]">
                Shipping, Cancellation &amp; Refund Policy
              </Link>
            </li>
            <li>
              <Link href="/policies/privacy" className="hover:text-[#19110B]">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/policies/terms" className="hover:text-[#19110B]">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href="/orders" className="hover:text-[#19110B]">
                Order &amp; Payment History
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#F0EEEB] py-5 px-5 md:px-10 text-[11px] text-[#6E6A67] flex flex-col sm:flex-row items-center justify-between max-w-[1440px] mx-auto gap-2">
        <span>© 2026 {storeName}. All rights reserved.</span>
        <span>Payments powered by Razorpay (INR)</span>
      </div>
    </footer>
  );
}

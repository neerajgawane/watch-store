import type { Metadata } from "next";
import { Inter, Cormorant_Garamond } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/CartContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-serif",
  display: "swap",
});

const STORE_NAME = process.env.NEXT_PUBLIC_STORE_NAME || "CHRONO ATELIER";

export const metadata: Metadata = {
  title: `${STORE_NAME} — Fine Timepieces`,
  description:
    "Curated luxury and minimalist timepieces. Precision craftsmanship with seamless online acquisition.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${cormorant.variable}`}>
      <body className="min-h-screen flex flex-col bg-white text-[#19110B] selection:bg-[#19110B] selection:text-white">
        <CartProvider>
          <Navbar storeName={STORE_NAME} />
          <main className="flex-1">{children}</main>
          <Footer storeName={STORE_NAME} />
        </CartProvider>
      </body>
    </html>
  );
}

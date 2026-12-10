import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "FicForge — Where Stories Are Forged",
  description:
    "A story-first home for fanfiction and original serialized fiction. Clean reading, creator ownership, and community.",
  icons: {
    icon: "/ficforge-favicon.png?v=2",
    shortcut: "/ficforge-favicon.png?v=2",
    apple: "/ficforge-favicon.png?v=2",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full">
      <body
        className={`${inter.variable} font-sans min-h-screen flex flex-col bg-[#050B16] text-white selection:bg-[#F97316]/30 selection:text-white`}
      >
        <Suspense fallback={null}>
          <Navbar />
        </Suspense>
        <main className="flex-1">{children}</main>
        <Suspense fallback={null}>
          <Footer />
        </Suspense>
      </body>
    </html>
  );
}

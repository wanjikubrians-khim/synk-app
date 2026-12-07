import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SynkProvider } from "@/lib/store";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Synk: Life, Date Commitment & Availability Hub",
  description: "Intimate date commitments, anti-double-booking shield, smart restocks, meal planning, and shared wishlist.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Synk",
  },
};

export const viewport: Viewport = {
  themeColor: "#F4F6F8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased bg-[#F4F6F8] text-[#111315]`}
    >
      <body className="min-h-full flex flex-col bg-[#F4F6F8] text-[#111315] selection:bg-[#00BA88]/20 selection:text-[#00BA88]">
        <SynkProvider>
          {children}
        </SynkProvider>
      </body>
    </html>
  );
}

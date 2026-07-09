import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Workout Tracker",
    template: "%s · Workout Tracker",
  },
  description: "Personal training operating system.",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-dvh">
        <Providers>
          <Sidebar />
          <main className="min-h-dvh md:pl-60">
            <div className="mx-auto w-full max-w-5xl px-5 pt-8 pb-28 md:px-10 md:py-12">
              {children}
            </div>
          </main>
          <MobileNav />
        </Providers>
      </body>
    </html>
  );
}

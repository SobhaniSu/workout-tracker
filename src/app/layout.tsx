import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Marcellus } from "next/font/google";
import { AppMain } from "@/components/layout/app-chrome";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { Providers } from "@/components/providers";
import { TimeZoneSync } from "@/components/timezone-sync";
import { BRAND } from "@/lib/brand/colors";
import { ICONS, SPLASHES, splashMedia } from "@/lib/brand/pwa-assets";
import { APP_VERSION } from "@/lib/version";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display capitals for the NITOR wordmark only (.wordmark). One weight.
const marcellus = Marcellus({
  variable: "--font-marcellus",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NITOR",
    template: "%s · NITOR",
  },
  applicationName: "NITOR",
  description: "Strength log.",
  // Private until the name is cleared (trademark, domain): no indexing.
  robots: { index: false, follow: false },
  // The tab icon is app/favicon.ico (the favicon cut at 16/32/48); only
  // the Home Screen icon is declared here.
  icons: { apple: ICONS.appleTouch.src },
  appleWebApp: {
    capable: true,
    title: "NITOR",
    statusBarStyle: "black-translucent",
    startupImage: SPLASHES.map((s) => ({ url: s.src, media: splashMedia(s) })),
  },
};

export const viewport: Viewport = {
  themeColor: BRAND.basalt,
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${marcellus.variable} h-full antialiased`}
    >
      <body className="min-h-dvh">
        <Providers>
          <Sidebar version={APP_VERSION} />
          <AppMain>{children}</AppMain>
          <MobileNav />
          <ServiceWorkerRegister />
          <TimeZoneSync />
        </Providers>
      </body>
    </html>
  );
}

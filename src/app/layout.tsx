import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#dc2626",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const ENV_PUBLIC_URL = process.env.NEXT_PUBLIC_APP_URL?.trim();
const PUBLIC_APP_URL = (
  ENV_PUBLIC_URL && /^https:\/\//i.test(ENV_PUBLIC_URL)
    ? ENV_PUBLIC_URL
    : process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://alpha-warriors-phi.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_APP_URL),
  title: "Alpha Warriors Fitness | Gym Management",
  description: "Modern gym management system for members, attendance, plans, and payments.",
  applicationName: "Alpha Warriors",
  openGraph: {
    title: "Alpha Warriors Fitness",
    description: "TRAIN • PUSH • DOMINATE — Official gym pass, verified receipts, and athlete portal.",
    siteName: "Alpha Warriors Fitness",
    images: [
      {
        url: `${PUBLIC_APP_URL}/logo.jpg`,
        width: 512,
        height: 512,
        alt: "Alpha Warriors Fitness Logo",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Alpha Warriors Fitness",
    description: "TRAIN • PUSH • DOMINATE",
    images: [`${PUBLIC_APP_URL}/logo.jpg`],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Alpha Warriors",
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "64x64", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        {/* iOS Safari Home Screen Crisp Icon Tags */}
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Alpha Warriors" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-gray-50 text-gray-900">
        {children}
      </body>
    </html>
  );
}

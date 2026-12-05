import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { API_BASE } from "../lib/api";
import "./globals.css";

// Athletic pairing: condensed, signage-style display for headlines and
// numbers; its regular-width sibling for body text, so the two read as one family.
const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://pose-pulse-five.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "PosePulse: Real-time AI Gym Coach",
    template: "%s · PosePulse",
  },
  description:
    "PosePulse watches your form through your webcam, counts every rep, and coaches you out loud in real time. Squats, push-ups, curls, presses and lunges. No hardware,, just a browser.",
  keywords: [
    "AI gym coach",
    "pose estimation",
    "form correction",
    "rep counter",
    "MediaPipe",
    "computer vision fitness",
  ],
  authors: [{ name: "Antra Singh", url: "https://github.com/Antra1705" }],
  openGraph: {
    type: "website",
    siteName: "PosePulse",
    title: "PosePulse: Real-time AI Gym Coach",
    description:
      "Real-time form coaching, powered by computer vision. Counts your reps and speaks a correction the moment your form slips.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "PosePulse: Real-time AI Gym Coach",
    description: "Real-time form coaching, powered by computer vision.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0B1220",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <head>
        {/* Open the TLS connection to the coach API early; the first real
            request (health ping / login) then skips the handshake. */}
        <link rel="preconnect" href={API_BASE} crossOrigin="anonymous" />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

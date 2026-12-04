import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Sora, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { ENV } from "@server/_core/env";
import "./globals.css";
import { AppProviders } from "./providers";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#020C32",
};

export const metadata: Metadata = {
  metadataBase: new URL(ENV.publicAppUrl),
  title: "IDEATE & INNOVATE",
  description:
    "IDEATE & INNOVATE — organised by Aurelith. Cohorts, webinars, workshops and courses helping students and young creatives explore AI, technology and digital skills.",
  keywords: [
    "IDEATE & INNOVATE",
    "I&I",
    "Aurelith",
    "cohorts",
    "AI and technology",
    "student innovation",
  ],
  authors: [{ name: "Aurelith" }],
  icons: {
    icon: "/favicon.png",
    apple: "/favicon.png",
  },
  openGraph: {
    type: "website",
    title: "IDEATE & INNOVATE",
    description:
      "Organised by Aurelith — cohorts, webinars, workshops and courses in AI, technology and creativity.",
    url: "/",
    siteName: "IDEATE & INNOVATE",
    images: [
      {
        url: "/preview.png",
        width: 1200,
        height: 630,
        alt: "IDEATE & INNOVATE — Organised by Aurelith",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "IDEATE & INNOVATE",
    description: "IDEATE & INNOVATE — organised by Aurelith.",
    images: ["/preview.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${spaceGrotesk.variable} ${jetbrainsMono.variable} ${sora.variable}`}
      suppressHydrationWarning
    >
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

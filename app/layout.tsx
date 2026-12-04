import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppProviders } from "./providers";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#020C32",
};

const appUrl = process.env.PUBLIC_APP_URL || "https://the-next-minds.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: "THE NEXT MIND — AI for Students",
  description:
    "THE NEXT MIND — AI for Students. A free initiative by Coach Jam Digital Solutions under JAM TO THE WORLD, helping young learners use AI for studying, research, creativity, projects and digital skills.",
  keywords: [
    "THE NEXT MIND",
    "AI for students",
    "Coach Jam Digital Solutions",
    "JAM TO THE WORLD",
    "student AI learning",
  ],
  authors: [{ name: "Coach Jam Digital Solutions" }],
  icons: {
    icon: "/favicon.png",
    apple: "/favicon.png",
  },
  openGraph: {
    type: "website",
    title: "THE NEXT MIND — AI for Students",
    description:
      "Learn how to actually use AI for studying, research, creativity, projects and useful digital skills.",
    url: "/",
    siteName: "THE NEXT MIND",
    images: [
      {
        url: "/preview.png",
        width: 1200,
        height: 630,
        alt: "THE NEXT MIND — AI for Students",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "THE NEXT MIND — AI for Students",
    description: "A free initiative by Coach Jam Digital Solutions under JAM TO THE WORLD.",
    images: ["/preview.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

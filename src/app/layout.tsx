import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IOC Collector — Threat Intelligence CSV Generator",
  description:
    "Collect threat intelligence indicators from MalwareBazaar, URLhaus, AlienVault OTX, ViriBack and C2IntelFeeds, then export a SumoLogic-compatible CSV.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

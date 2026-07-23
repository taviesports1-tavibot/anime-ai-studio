import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const geist = Geist({
  subsets: ["latin", "cyrillic"],
  variable: "--font-geist",
});

export const metadata: Metadata = {
  title: { default: "Anime AI Studio", template: "%s — Anime AI Studio" },
  description: "Русскоязычная ИИ-студия вертикальных видео",
  manifest: "/manifest.webmanifest",
  other: { "codex-preview": "development" },
  icons: { icon: "/favicon.svg", apple: "/icons/icon-192.svg" },
};

export const viewport: Viewport = {
  themeColor: "#08090d",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body className={`${geist.variable} antialiased`}>
        <AppShell>{children}</AppShell>
        <PwaRegister />
      </body>
    </html>
  );
}

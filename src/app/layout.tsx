import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/ui/components/AppShell";
import "./globals.css";

export const metadata: Metadata = { title: "METS Fitness", description: "Workouts, nutrition and progress in one place." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

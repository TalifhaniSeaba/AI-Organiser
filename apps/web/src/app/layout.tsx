import type { Metadata } from "next";
import { ThemePreferenceSync } from "@/components/theme-preference";
import "./globals.css";

export const metadata: Metadata = {
  title: "Focus Flow",
  description: "A calmer place to organise school and work.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><ThemePreferenceSync />{children}</body>
    </html>
  );
}

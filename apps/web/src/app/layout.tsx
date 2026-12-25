import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Organiser",
  description: "A calmer place to organise school and work.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

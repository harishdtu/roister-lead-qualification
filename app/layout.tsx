import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Roister Lead Qualification",
  description: "Campaign lead qualification and data cleaning"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

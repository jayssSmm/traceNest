import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TraceNest",
  description: "Codebase intelligence and dependency visualization",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

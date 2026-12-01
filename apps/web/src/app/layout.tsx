import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "SkillPath",
  description: "Five minutes a day towards the role you want.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
          {children}
        </main>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { THEME_BOOT } from "@/lib/theme";
import "./globals.css";

const FAVICON =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='22' fill='%230b0d12'/><g fill='%23f59e0b'><rect x='20' y='20' width='26' height='26' rx='6'/><rect x='54' y='20' width='26' height='26' rx='6' opacity='.6'/><rect x='20' y='54' width='26' height='26' rx='6' opacity='.6'/><rect x='54' y='54' width='26' height='26' rx='6'/></g></svg>";

export const metadata: Metadata = {
  title: { default: "Guitar Resources", template: "%s · Guitar Resources" },
  description: "Interactive guitar and music theory tools: Woodshed Studio (scales, chords, tuner, MIDI and sheet music), circle of fifths and more.",
  icons: { icon: FAVICON },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <div className="bg-grid" aria-hidden />
        <SiteHeader />
        {children}
        <footer style={{ padding: "12px 16px", textAlign: "right", fontSize: 12, opacity: 0.65 }}>
          &copy; 2026 Jon Christie &middot;{" "}
          <a href="https://jonchristie.net" style={{ color: "inherit" }}>jonchristie.net</a>
        </footer>
      </body>
    </html>
  );
}

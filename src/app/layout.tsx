import "@fontsource-variable/inter";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Learnova — Your personal study space", template: "%s · Learnova" },
  description: "Explore a personalized study workspace for notes, practice, and progress.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a
          href="#main"
          className="sr-only z-50 bg-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:p-3"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
